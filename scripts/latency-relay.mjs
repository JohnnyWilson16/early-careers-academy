// Load-test helper. TCP relay on 54330 that delays every chunk to PostgreSQL on 54329 by DELAY ms in each
// direction, so a local database behaves like a remote one. Usage: DELAY=20 node scripts/latency-relay.mjs
import net from "node:net";
const DELAY = Number(process.env.DELAY ?? 20);
net.createServer((client) => {
  const up = net.connect(54329, "127.0.0.1");
  const pipe = (from, to) => from.on("data", (d) => setTimeout(() => to.write(d), DELAY));
  pipe(client, up); pipe(up, client);
  const end = () => { client.destroy(); up.destroy(); };
  client.on("error", end); up.on("error", end); client.on("close", end); up.on("close", end);
}).listen(54330, "127.0.0.1", () => console.log(`relay 54330 -> 54329, ${DELAY} ms each way`));
