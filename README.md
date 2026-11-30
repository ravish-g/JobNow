this is our internet programming project - JobNow

## Deploy on alwaysdata

1. In an SSH session on your alwaysdata account, run `git clone --branch main https://github.com/ravish-g/JobNow.git ~/jobnow`.
2. In the alwaysdata dashboard, open **Web → Sites** and edit the site for your account's address. Choose **Node.js** and version **24**.
3. Set the command to `node /home/ACCOUNT/jobnow/server.js`. Replace `ACCOUNT` with your alwaysdata account name.
4. In the site's environment variables, set `JOBNOW_PUBLIC_URL=https://ACCOUNT.alwaysdata.net` using your actual address. JobNow reads the IP and port assigned by alwaysdata.
5. Save the site and open its HTTPS address. Sign up with a demo email, log in, restart the site from the dashboard, and log in again to check that the account was saved.

JobNow creates `jobnow.db` in the cloned folder on first startup. To update the code later, run `git -C ~/jobnow pull --ff-only` over SSH and restart the site. This keeps the same database for existing accounts and applications.

[alwaysdata Node.js setup guide](https://help.alwaysdata.com/en/docs/web-hosting/languages/nodejs/configuration/)
