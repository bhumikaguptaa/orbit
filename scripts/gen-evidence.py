#!/usr/bin/env python3
"""Runs the contract and unit tests and writes their real results to apps/web/lib/evidence.json.
The app's /demo page shows this file, so the numbers are never typed by hand. Needs Foundry and Node."""
import json, os, re, subprocess, sys, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTRACTS = os.path.join(ROOT, "packages", "contracts")
WEB = os.path.join(ROOT, "apps", "web")
os.environ["PATH"] = os.path.expanduser("~/.foundry/bin") + os.pathsep + os.environ["PATH"]


def run(cmd, cwd):
    p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


code, out = run(["forge", "test", "--json"], CONTRACTS)
if code != 0:
    sys.exit("contract tests failed; evidence not written\n" + out[-2000:])
suites = json.loads(out[out.index("{"):].split("\n")[0])
tests = []
for suite, data in suites.items():
    for name, result in data["test_results"].items():
        kind = result.get("kind", {})
        if "Invariant" in kind:
            # forge reports one entry per invariant suite; list the invariant functions that exist in its source
            source = open(os.path.join(CONTRACTS, suite.split(":")[0])).read()
            for n in re.findall(r"function (invariant_\w+)\(", source):
                tests.append({"name": n, "passed": result["status"] == "Success"})
        elif name.startswith("test_print"):
            continue  # prints inputs for the proof fixture; not a check
        else:
            tests.append({"name": name.split("(")[0], "passed": result["status"] == "Success"})

code, cov = run(["forge", "coverage", "--report", "summary"], CONTRACTS)
row = next(l for l in cov.splitlines() if "src/OrbitCircle.sol" in l)
lines, statements, branches, functions = [c.split("%")[0].strip() + "%" for c in row.split("|")[2:6]]
registry_row = next(l for l in cov.splitlines() if "src/RecordRegistry.sol" in l)
registry_lines = registry_row.split("|")[2].split("%")[0].strip() + "%"

code, unit = run(["node", "--test", "lib/feed.test.ts", "lib/privateProof.test.ts"], WEB)
if code != 0:
    sys.exit("unit tests failed; evidence not written\n" + unit[-2000:])
unit_passed = int(re.search(r"pass (\d+)", unit).group(1))

evidence = {
    "generated": datetime.date.today().isoformat(),
    "contractTests": sorted(tests, key=lambda t: t["name"]),
    "coverage": {"lines": lines, "statements": statements, "branches": branches, "functions": functions},
    "registryLines": registry_lines,
    "unitTestsPassed": unit_passed,
}
with open(os.path.join(WEB, "lib", "evidence.json"), "w") as f:
    json.dump(evidence, f, indent=2)
    f.write("\n")
print(f"{len(tests)} contract tests, {unit_passed} unit tests, line coverage {lines}")
