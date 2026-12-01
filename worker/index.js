// Workers の静的アセットは、末尾スラッシュなしの URL(/plog)を /plog/ へ 307(一時的な転送)で返し、
// これは設定では変えられない。canonical・サイトマップと同じ「末尾スラッシュあり」への
// 恒久的な転送として扱わせたいので、307 を 301 に差し替えて返す。
export default {
  /**
   * @param {Request} request
   * @param {{ ASSETS: { fetch: (request: Request) => Promise<Response> } }} env
   */
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    if (response.status !== 307) return response;
    return new Response(null, { status: 301, headers: new Headers(response.headers) });
  },
};
