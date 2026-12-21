import { OffPlumb } from "@/components/site/OffPlumb";

/* Fallback for notFound() thrown inside a page. Unknown paths are rewritten by the proxy to /[lang]/lost,
   which is rendered on the server with a 404 status. */
export default function NotFound() {
  return <OffPlumb />;
}
