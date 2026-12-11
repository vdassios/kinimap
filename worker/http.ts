export const text = (body: string, status: number) => new Response(body, { status });

export const json = (data: unknown, status = 200) => Response.json(data, { status });
