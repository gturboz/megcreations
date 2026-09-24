# Meg Creations

Website for Meg Creations: secondhand furniture, found and finished by Meg.
Hosted on Cloudflare Pages from this repository (`gturboz/megcreations`).

## Files

- `index.html`: the page
- `style.css`: all styles
- `script.js`: everything the page does, including studio mode
- `data/listings.json`: the pieces for sale. Studio mode updates this file for you.
- `_headers`: security headers that Cloudflare Pages applies to every page

## Cloudflare Pages setup

1. In Cloudflare, go to **Workers & Pages → Create → Pages → Connect to Git**, then pick `gturboz/megcreations`.
2. Use these build settings:
   - **Framework preset:** None
   - **Build command:** leave blank
   - **Build output directory:** `/`
3. Deploy. Cloudflare rebuilds the site automatically every time this repository changes, including when Meg saves in studio mode.

## Studio mode (adding and editing pieces)

Press **Alt + G** on the site and enter the studio PIN.

The first time Meg saves anything on a device, the site asks for a **GitHub access token**. Saving writes the listings straight into this repository, and the token is what allows that. To make one:

1. On GitHub, go to **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Under **Repository access**, choose **Only select repositories** and pick `megcreations`.
3. Under **Permissions → Repository permissions**, set **Contents** to **Read and write**.
4. Generate the token, copy it, and paste it into the site when asked.

The token stays in that browser only. It is never put into the site's code. If it expires, the site asks for a new one.

After a save, Meg sees the change straight away. Visitors see it once Cloudflare finishes rebuilding, which usually takes about a minute.

If the repository is ever renamed or moved, update `GH_OWNER` and `GH_REPO` in `script.js` (search for "GitHub storage").
