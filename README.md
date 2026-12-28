# Fox Code Adventure

A browser-based block-programming game built with React, Vite and Blockly.

## Run locally

1. Install Node.js (18+ recommended).
2. In this folder run:

   ```bash
   npm install
   npm run dev
   ```

3. Open the local URL printed by Vite (usually http://localhost:5173).

## Build for deployment

```bash
npm run build
```

The production site is generated in `dist/`.

## Deploy to GitHub + Netlify

- Push this folder to a GitHub repository.
- In Netlify choose **Add new site → Import an existing project** and select the repository.
- Build command: `npm run build`
- Publish directory: `dist`

## Notes

- All seven custom Blockly blocks are available in every level.
- Repeat, Forever, If Path Right and If Path Left accept nested statements.
- Level selection is always open; each workspace is saved in browser local storage.
- Run executes the program incrementally. Incorrect movement is animated until the fox reaches a blocked tile, the command sequence ends, or the safety limit is reached.
- Level layouts are editable in `src/main.jsx` in the `LEVELS` array. The screenshots do not expose exact tile coordinates, so the first four maps are playable grid interpretations and the maze is a hand-built corridor approximation. Tune coordinates there to match your final game artwork precisely.
