# make buildBackend / buildFrontend: build each half. make runBackend / runFrontend: run them locally.
.PHONY: build buildBackend buildFrontend runBackend runFrontend

build: buildBackend buildFrontend

# Copies ABIs and addresses into backend/, installs the Python packages and runs its tests.
buildBackend:
	./scripts/sync-backend.sh
	test -d backend/.venv || uv venv --python 3.13 backend/.venv
	uv pip install -p backend/.venv/bin/python -r backend/requirements-dev.txt
	cd backend && .venv/bin/python -m pytest -q

buildFrontend:
	pnpm install --frozen-lockfile
	pnpm build

runBackend:
	cd backend && .venv/bin/uvicorn main:app --reload --port 8000

runFrontend:
	pnpm --filter web start
