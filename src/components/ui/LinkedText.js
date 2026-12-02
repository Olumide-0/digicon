import Link from "next/link";

// Plain text where [label](/path) becomes a link, e.g. "Go to [My Account](/account)."
export default function LinkedText({ text }) {
  const parts = String(text).split(/(\[[^\]]+\]\([^)]+\))/g);
  return parts.map((part, i) => {
    const m = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    return m ? (
      <Link key={i} href={m[2]} className="font-medium text-brand underline-offset-2 hover:underline">
        {m[1]}
      </Link>
    ) : (
      part
    );
  });
}
