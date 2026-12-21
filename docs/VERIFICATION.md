# Development verification • 21 December 2026

Windows • Node 24.19.0 • Python 3.12.9 • cryptography 43.0.3 • Expo 57.0.12 • React Native 0.86.2

| Check | Result |
| --- | --- |
| python -m unittest discover -s backend -q | 24 passed, including the original 22 tests |
| npm test from mobile | 8 passed |
| Offline Expo export for Android, iOS and web | Passed. Native Hermes bundles and static web output generated in mobile/dist. |
| React DOM static render with safe area, storage and updates mocked | Example scoreboard, Miles Reed, Prelims, slip heading and 2.06 price present |

npm registry DNS failed. Local third-party packages from the installed payan dependency tree were used for the offline check. No clean install, lockfile or native expo-updates package was available. Metro used the disabled updates fallback. Reinstall from the declared package.json with registry access before building a release.

No device was attached. Browser screenshot capture did not succeed. Native interaction, accessibility, storage persistence, installation, signed updates, live NBA data, live DeepSeek search and estimates, deployment and statistical calibration remain unverified. The Python checks use fake transports. No live odds or injury sources were queried.
