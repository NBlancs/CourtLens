# Phase 1 | Developer update channel

Use one isolated HTTPS feed and one signing key per environment. The launcher trusts the public key supplied on the client. Set this independently of the feed. Do not use a shared writable installation. Close additional app instances before updating.

## First release rehearsal

1. Keep an unchanged extracted copy of build 1 as the test client. Use another copy as publisher. Install dependencies in each per README. Work in the publisher folder.
2. On a trusted signing machine create the private key once in an access-restricted location outside the repo. Back it up securely. This command prints the public key only.

~~~powershell
.\.venv\Scripts\python.exe release.py init "$HOME\courtlens-dev.key"
~~~

3. Change the first line of publisher app.py to BUILD = 2 and make a visible UI change. Run all tests and smoke-test startup. Sign only reviewed builds.

~~~powershell
.\.venv\Scripts\python.exe -m unittest -v
if ($LASTEXITCODE -ne 0) { throw "Tests failed" }
.\.venv\Scripts\python.exe release.py sign "$HOME\courtlens-dev.key"
~~~

4. Publish only latest.json at your stable HTTPS URL. It contains base64 Python source and an Ed25519 signature covering the exact bytes including the build number. Do not upload secrets. In the client PowerShell session replace both placeholders.

~~~powershell
$env:COURT_FEED = 'https://YOUR-HOST/dev/latest.json'
$env:COURT_PUBLIC_KEY = 'PASTE_PUBLIC_KEY'
.\.venv\Scripts\python.exe launcher.py
~~~

5. Click Check for updates. Decline once and verify build 1 remains. Check again, accept, then reopen. Verify build 2 and check again for no newer build. Repeat with a corrupted test feed to verify rejection. Each new iteration needs a higher integer.
6. To restore the last installed source from the same folder run the following. Remove the bad feed before retrying.

~~~powershell
.\.venv\Scripts\python.exe launcher.py --rollback
~~~

Rollback requires previous.py from a successful install. It is manual and keeps only one previous build. Local files are trusted. Build comparison uses the currently installed build. After rollback a previously signed higher build is eligible again.

## Scope

The updater compiles verified source before replacing app.py via same-directory atomic rename. It does not update Python, dependencies, launcher.py or tests. Supply a new reviewed full package for those changes or key rotation. A signed build can execute arbitrary Python. Protect the signing machine. This is a development channel with no automatic crash recovery or key revocation. Before wider release add a persistent highest accepted build, installation lock, dependency lockfile, protected trust configuration and post-start health check.
