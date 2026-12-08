"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function JoinSlug() {
  const router = useRouter();
  const [text, setText] = useState("");
  const slug = text.trim().toLowerCase().replace(/\s+/g, "-");
  const valid = /^[a-z]+-\d{2}$/.test(slug);

  return (
    <form
      className="card narrow"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) router.push(`/join/${slug}`);
      }}
    >
      <h2>Join with a slug</h2>
      <label htmlFor="slug">The code on the host&apos;s screen</label>
      <input id="slug" value={text} onChange={(e) => setText(e.target.value)} placeholder="maple-42" autoCapitalize="none" autoCorrect="off" />
      <button disabled={!valid}>Continue</button>
    </form>
  );
}
