// Runs only when no file has the asked name: "/" gets index.html, anything else is a real 404.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/") return new Response("Not found", { status: 404 });
    url.pathname = "/index.html";
    return env.ASSETS.fetch(new Request(url, request));
  },
};
