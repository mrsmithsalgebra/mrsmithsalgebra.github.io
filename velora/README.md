# Velora V5

## GitHub Pages
1. Make a new public repository on github.com.
2. Upload everything inside the velora folder, keeping the folders.
   If .github did not upload: Add file > Create new file, name it .github/workflows/pages.yml, paste the contents.
3. Settings > Pages > Source: GitHub Actions.
4. Actions tab > Deploy Velora > Run workflow.
5. Open https://YOURNAME.github.io/REPONAME/ (keep the final slash).

## Free fallback: your own computer
Install Node.js, open a terminal in this folder, then run:

    npm install
    npm run build
    npm run serve

Open http://localhost:8080

## Changing things
src/config.js holds the relay address, home tiles, videos and comics.
The default relay is a public server run by someone else. Do not sign in to accounts through it.
