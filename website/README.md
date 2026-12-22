# askXpert website

A static, animated marketing website for the askXpert app. Plain HTML, CSS and JavaScript: no build step and no frameworks.

## Folder structure

```
website/
├── index.html          Home page (hero, categories, how it works, mobile app tour, for experts, pricing, FAQ, download)
├── privacy.html        Privacy policy (same text as the app)
├── terms.html          Terms & conditions (same text as the app)
├── css/
│   └── style.css       All styles and animations
├── js/
│   └── main.js         Scroll reveals, counters, chat demo, app tour, earnings calculator, mobile menu
├── assets/
│   └── img/            askXpert logo (colour and white), app icon, favicon
└── README.md
```

## Before you publish: update these

| What | Where |
|---|---|
| Google Play link | `index.html`: the first `<a class="store" href="#">`. Replace `#` with your Play Store URL |
| App Store link | `index.html`: the second `<a class="store" href="#">` |
| Contact email | `index.html` (footer "Contact us"), `privacy.html` and `terms.html`. Replace `support@example.com` |
| Legal text | Have `privacy.html` and `terms.html` reviewed. They copy the app's current text, including its "Last updated" date |

Until the store links are set, the store buttons show a "Coming soon" message.

## Preview locally

Open `index.html` in a browser, or run a local server from this folder:

```
npx serve .
```

## Publish (pick one, all have free plans)

- **Netlify:** go to app.netlify.com/drop and drag this `website` folder onto the page.
- **Firebase Hosting** (same project as the app): `firebase init hosting` with `website` as the public directory, then `firebase deploy --only hosting`.
- **GitHub Pages:** push this folder to a repository, then Settings → Pages → deploy from the branch.
- **Vercel:** import the folder as a project; no build command needed.
- **Any web host (cPanel, Hostinger, GoDaddy):** upload the contents of this folder to `public_html`.

## Notes

- Fonts load from Google Fonts (Inter). Without internet access the site falls back to the system font.
- All animations switch off for visitors who have "reduce motion" turned on.
- The phone screens in the app tour are drawn in HTML/CSS, so they stay sharp on every screen. Replace them with real app screenshots later if you prefer.
