Deno.serve(() =>
  new Response(JSON.stringify({ error: 'Legacy provider sync retired' }), {
    status: 410,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  }),
);
