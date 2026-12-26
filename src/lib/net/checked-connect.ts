import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import net, { isIP, type LookupFunction } from "node:net";
import { PublicFetchError } from "@/lib/net/public-fetch";

/*
 * Connecting to addresses that have already been checked. A name can answer
 * differently a moment after it's checked, so the check's own answer is used
 * for the connection instead of asking again. The name itself is kept for
 * certificates and Host headers.
 */

/** Gives the checked addresses for any name, so nothing is looked up again. */
export function lookupFrom(addresses: readonly string[]): LookupFunction {
  return (hostname, options, callback) => {
    const wanted = options.family === 4 || options.family === 6 ? options.family : 0;
    const list = addresses.map((address) => ({ address, family: isIP(address) })).filter((entry) => entry.family !== 0 && (!wanted || entry.family === wanted));
    if (list.length === 0) return callback(Object.assign(new Error(`Couldn't find ${hostname}.`), { code: "ENOTFOUND" }), "", 0);
    if (options.all) (callback as unknown as (error: null, list: Array<{ address: string; family: number }>) => void)(null, list);
    else callback(null, list[0].address, list[0].family);
  };
}

/** A socket whose `connect(port, host)` goes to the checked addresses, for drivers that open it themselves. */
export function checkedSocket(addresses: readonly string[]): net.Socket {
  const socket = new net.Socket();
  const connect = socket.connect.bind(socket);
  socket.connect = ((port: number, host: string) => connect({ port, host, lookup: lookupFrom(addresses) })) as typeof socket.connect;
  return socket;
}

/**
 * An http or https request to checked addresses, as a fetch-style Response.
 * Redirects aren't followed (a 3xx comes back as it is), and the body is the
 * caller's to read with a limit.
 */
export function fetchChecked(input: string, init: RequestInit, addresses: readonly string[]): Promise<Response> {
  const url = new URL(input);
  if (url.protocol !== "https:" && url.protocol !== "http:") return Promise.reject(new PublicFetchError("Only http:// and https:// addresses can be used."));
  if (init.body !== undefined && init.body !== null && typeof init.body !== "string") return Promise.reject(new PublicFetchError("Only text request bodies are supported."));
  const headers: Record<string, string> = Object.fromEntries(new Headers(init.headers));
  if (typeof init.body === "string") headers["content-length"] = String(Buffer.byteLength(init.body));
  return new Promise<Response>((resolve, reject) => {
    const request = (url.protocol === "https:" ? httpsRequest : httpRequest)(
      url,
      { method: init.method ?? "GET", headers, lookup: lookupFrom(addresses), signal: init.signal ?? undefined },
      (incoming) => {
        const answer = new Headers();
        for (const [name, value] of Object.entries(incoming.headers)) for (const entry of [value ?? []].flat()) answer.append(name, entry);
        const status = incoming.statusCode ?? 502;
        const empty = status === 204 || status === 205 || status === 304;
        if (empty) incoming.resume();
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            incoming.on("data", (chunk: Buffer) => {
              controller.enqueue(new Uint8Array(chunk));
              if ((controller.desiredSize ?? 1) <= 0) incoming.pause();
            });
            incoming.on("end", () => controller.close());
            incoming.on("error", (error) => controller.error(error));
          },
          pull() {
            incoming.resume();
          },
          cancel() {
            incoming.destroy();
          },
        });
        resolve(new Response(empty ? null : body, { status: status < 200 || status > 599 ? 502 : status, headers: answer }));
      },
    );
    request.on("error", reject);
    if (typeof init.body === "string") request.write(init.body);
    request.end();
  });
}
