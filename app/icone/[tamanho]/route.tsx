import { ImageResponse } from "next/og";

export const dynamic = "force-static";
export const dynamicParams = false;

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#0b63ce"/><circle cx="206" cy="196" r="86" fill="#ffc93c"/><g fill="#fff"><circle cx="196" cy="320" r="66"/><circle cx="280" cy="274" r="88"/><circle cx="360" cy="322" r="64"/><rect x="196" y="310" width="164" height="76"/></g></svg>`;

export function generateStaticParams() {
  return [{ tamanho: "192" }, { tamanho: "512" }];
}

export async function GET(_: Request, { params }: { params: Promise<{ tamanho: string }> }) {
  const lado = Number((await params).tamanho);
  return new ImageResponse(
    <img alt="" width={lado} height={lado} src={`data:image/svg+xml,${encodeURIComponent(SVG)}`} />,
    { width: lado, height: lado },
  );
}
