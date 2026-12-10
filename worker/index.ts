export interface Env {
  DB: D1Database;
  MAP_KEY: string;
}

export default {
  async fetch(): Promise<Response> {
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;
