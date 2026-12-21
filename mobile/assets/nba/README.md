# NBA media

The app bundles one current team logo per franchise and at most one headshot per current player. Metro loads the static paths in index.js. The roster.json manifest records NBA and ESPN IDs, team codes, source URLs and image modification dates. Filenames use NBA team abbreviations and ESPN player IDs. The app does not contact image servers at runtime.

From the repository root, with the Python backend requirements installed, run the following commands to sync roster changes and verify the assets.

~~~sh
python mobile/scripts/sync-media.py
node --test mobile/tests/media.test.js
~~~

Use --refresh to recheck existing portraits. ESPN supplies the current roster and the dark-background team logos. Player images come from the NBA headshot CDN, with ESPN as a fallback. For players the sync uses July 1 of the season's starting year as the earliest accepted CDN modification date. That date indicates when the file changed, not when the portrait was taken. A midseason trade can leave a player in the previous team's jersey. Team logos can remain unchanged for multiple seasons.

Missing portraits use the default profile icon. Only the latest roster is kept. The assets remain the property of their respective rights holders.
