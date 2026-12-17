# Pub-Sub Notifications (SENG315/451 Homework III)

Publishers send notifications to a topic; a broker routes each one to that topic's subscribers. Any browser tab can publish and subscribe.

## Run locally

```bash
npm install
npm run dev        # broker on :8080, client on :5173
npm test           # server unit + integration tests
npm run typecheck  # tsc --noEmit in every package
```

Open several tabs at http://localhost:5173. Add `?debug` to show the raw-message box.

## Environment variables

| Variable | Where | Default |
| --- | --- | --- |
| `PORT` | server | `8080` |
| `VITE_BROKER_URL` | client (build time) | `ws://localhost:8080` |

## Deployment

- Broker: Render Free web service from `render.yaml`. **Live URL:** _TODO_
- Client: Netlify from `netlify.toml`; set `VITE_BROKER_URL=wss://<render-host>`. **Live URL:** _TODO_

## Known limitations

- Render Free sleeps after 15 minutes idle and takes about a minute to wake. Open the app before presenting.
- History is in memory and is lost when the broker sleeps or restarts.
