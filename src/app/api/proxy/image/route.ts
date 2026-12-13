import { proxy } from "@/lib/products/proxy";

export async function GET(request: Request) {
  return proxy(request, "image");
}
