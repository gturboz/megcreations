import { onRequestPost } from './functions/api/save.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === 'megcreations.co.uk') {
      url.hostname = 'megsstudio.co.uk';
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }
    if (url.pathname === '/api/save') {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
      return onRequestPost({ request, env });
    }
    return env.ASSETS.fetch(request);
  }
};
