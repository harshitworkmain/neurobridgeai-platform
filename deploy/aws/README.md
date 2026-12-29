# Putting Neurobridge on AWS

One small server in Mumbai runs everything except the database: [Caddy](https://caddyserver.com/) serves the website with HTTPS, the Node server answers `/api`, and the speech service listens on the same machine only. The database and sign-in stay on Supabase. [setup.sh](setup.sh) does the work on the server.

**For trying and showing with made-up details only.** [Running Neurobridge](../../docs/safety/running.md) lists what must be true before a real family joins.

## What it costs

The server runs only while you show it. You start and stop it in the EC2 console. Prices for Mumbai, 29 December 2026:

| | Cost |
|---|---|
| Stopped: only its 12 GB disk | **$1.09 a month** |
| Running: `t3.small`, 2 GB of memory, and its address | **under 3 cents an hour** |
| For example 20 hours of demos in a month | $1.64 |
| Left on by mistake for a whole month | $21 |

Three things keep it that low:

- **No fixed address.** An Elastic IP would cost $3.65 a month, also while the server is stopped. Instead the server tells DuckDNS its new address each time it starts.
- **It stops itself** after 60 minutes without use, or after 10 hours in any case, so a forgotten server costs a few cents.
- **A warning by email** when the whole account uses more than $12 or $20 in a month.

**All servers of the account share the credits, and on the free plan AWS closes the whole account when they are used up or after 6 months, whichever comes first,** the other sites too ([AWS](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)). Billing → Credits shows what is left.

## Steps

Commands for the laptop go in PowerShell, one at a time. Replace `YOUR-IP` and `YOUR-NAME` everywhere.

### 1. Start the server

In the [EC2 console](https://ap-south-1.console.aws.amazon.com/ec2/home?region=ap-south-1#LaunchInstances:), with **Asia Pacific (Mumbai)** at the top right:

- **Name:** `neurobridge`
- **System:** Ubuntu, then **Ubuntu Server 24.04 LTS**, 64-bit (x86)
- **Instance type:** `t3.small`
- **Key pair:** Create new key pair, name `neurobridge`, type ED25519, format `.pem`. The file downloads once. Keep it private.
- **Network settings:** tick all three: SSH traffic from **My IP**, HTTPS traffic from the internet, HTTP traffic from the internet
- **Storage:** 12 GB, gp3
- **Advanced details:** Shutdown behavior **Stop**, and Credit specification **Unlimited**. Leave the rest as it is. Unlimited lets the server work at full speed right after a start and costs a few cents at most for such short use. With Standard it would crawl.

Press **Launch instance**. Its **Public IPv4 address**, on the instance's page, is `YOUR-IP` below. You need it only today: afterwards the name works everywhere.

### 2. Get a free name

The camera and microphone work only over HTTPS, and HTTPS needs a name. At [duckdns.org](https://www.duckdns.org), add a new name for this site. The site will be `https://YOUR-NAME.duckdns.org`.

The server needs the **token** at the top of that page, and one token can change every name of its account. If another live site has its name there, sign in with a different login (for example GitHub instead of Google) and add the new name in that new account. Then this server can never touch the other site. Never paste the token in a chat.

### 3. Tell Supabase the new address

Supabase → your project → Authentication → URL Configuration. Without this, the links in sign-up and password emails lead to the wrong place.

- **Site URL:** `https://YOUR-NAME.duckdns.org/app`
- **Redirect URLs:** add `https://YOUR-NAME.duckdns.org/app`. Keep `http://localhost:5173/app` for work on the laptop.

### 4. Sign in to the server

On the laptop:

```powershell
cd "C:\Windows VM Common Shi\Neurobridge AI"
```
```powershell
mkdir "$HOME\.ssh" -Force
```
```powershell
move "$HOME\Downloads\neurobridge.pem" "$HOME\.ssh\neurobridge.pem"
```
```powershell
icacls "$HOME\.ssh\neurobridge.pem" /inheritance:r /grant:r "$($env:USERNAME):R"
```
```powershell
ssh -i "$HOME\.ssh\neurobridge.pem" ubuntu@YOUR-IP
```

Answer `yes` to the question. Now you are on the server. Get the code there:

```bash
git clone --depth 1 https://github.com/harshitworkmain/neurobridgeai-platform neurobridge
```

Leave this window open.

### 5. Copy the models

They are not in the repository. In a **second** PowerShell window on the laptop:

```powershell
cd "C:\Windows VM Common Shi\Neurobridge AI"
```
```powershell
scp -i "$HOME\.ssh\neurobridge.pem" -r models ubuntu@YOUR-IP:neurobridge/
```
```powershell
scp -i "$HOME\.ssh\neurobridge.pem" ml\speech_service\gru.safetensors ubuntu@YOUR-IP:neurobridge/ml/speech_service/
```

### 6. Copy the four settings

Only these four go to the server. The keys for backups and research stay on the laptop. Never paste any of them in a chat.

```powershell
Get-Content .env | Where-Object { $_ -match '^(DATABASE_URL|SUPABASE_URL|SUPABASE_PUBLISHABLE_KEY|SUPABASE_SECRET_KEY)=.' } | Set-Content -Encoding ascii "$env:TEMP\server.env"
```
```powershell
scp -i "$HOME\.ssh\neurobridge.pem" "$env:TEMP\server.env" ubuntu@YOUR-IP:neurobridge/.env
```
```powershell
Remove-Item "$env:TEMP\server.env"
```

### 7. Set it up

In the **first** window, on the server:

```bash
bash neurobridge/deploy/aws/setup.sh YOUR-NAME.duckdns.org
```

It asks once for the DuckDNS token. Paste it and press Enter; it stays hidden. Then it installs everything, builds the website, brings the database up to date and starts the services, which come back by themselves after every start. It ends with `Ready: https://YOUR-NAME.duckdns.org`. If it stops, it says why. Running it again is safe.

### 8. Try it

- `https://YOUR-NAME.duckdns.org/api/v2/health` says `{"ok":true}`.
- **Look around** works without an account.
- Sign in with your own account, and play one game with the camera on a phone.
- Stop the server and start it again, as below, and see that the site comes back.

## Before and after a demo

- **Start:** [EC2 → Instances](https://ap-south-1.console.aws.amazon.com/ec2/home?region=ap-south-1#Instances:), select `neurobridge`, Instance state → **Start instance**. The site is back in about two to three minutes. Its address inside AWS changes, the name stays.
- **Stop:** the same menu → **Stop instance**. Never "Terminate", which deletes the server.
- **Sign-in stopped working?** Supabase pauses a free project after about a week without use ([Supabase](https://supabase.com/docs/guides/platform/free-project-pausing)). Open the project in Supabase and press **Resume project** a while before the demo. "Look around" works without it.
- **A longer event:** `sudo nano /etc/neurobridge-sleep` on the server changes the 60 minutes and the 10 hours. `IDLE_MINUTES=0` switches the automatic stop off.

Use means that the app asks the server for something. A page that is only open does not count, and an open SSH window does, up to the 10 hours.

## Good to know

- **Accounts for others:** Supabase's own email service writes only to members of your Supabase team, at most 2 emails an hour ([Supabase](https://supabase.com/docs/guides/auth/auth-smtp)). So a stranger cannot finish signing up, but can look around. For a teammate, use Supabase → Authentication → Users → Add user, and tick Auto Confirm User. To open sign-up to everyone, first set up an email provider under Authentication → SMTP.
- **One server at a time:** the server on AWS and `node server/index.js` on the laptop use the same database, and the free database takes few connections. Stop the laptop's server while the site is in use, or work with `LOCAL_DATABASE`.
- **The eye model can be downloaded** by anyone who opens the site, because it runs in the browser. It is for non-commercial research and demos. To leave it out, delete `models/gaze` on the laptop before step 5: the app works without following the eyes.
- **SSH later:** use the name, `ubuntu@YOUR-NAME.duckdns.org`. It stops working when your home internet gets a new address. EC2 → Security Groups → Edit inbound rules → SSH → My IP.
- **Video calls** between strict networks need a relay server, which this setup does not have.

## Update

After the next section, every push to `main` that passes the tests updates the site. By hand, on the server:

```bash
bash ~/neurobridge/deploy/aws/update.sh
```

It fetches the newest `main` and sets it up. If the new version does not start, the one before comes back by itself. Changes to the database are not undone. Models and `.env` are not in the repository, so after a change copy them again (steps 5 and 6) and run the command above.

## Let GitHub deploy

Once, after the site is live. GitHub then deploys without a stored key and without an open SSH port: it proves with a token that lasts minutes that it is the `main` branch of this repository, and may only start the update above, on this one server, and start or stop that server around it.

1. Start the server. In the AWS console, in the Mumbai region, open **CloudShell** (the `>_` sign at the bottom left) and run:
   ```bash
   git clone --depth 1 https://github.com/harshitworkmain/neurobridgeai-platform neurobridge
   ```
   ```bash
   bash neurobridge/deploy/aws/connect-github.sh
   ```
   It asks for your email address for the cost warning. If it says that the server has not reported yet, run the command it shows on the server, then the script again.
2. It prints three names with their values. Add them on GitHub under [Settings → Secrets and variables → Actions → Variables](https://github.com/harshitworkmain/neurobridgeai-platform/settings/variables/actions) with **New repository variable**. They are not secret.
3. Push something to `main`. On the [Actions page](https://github.com/harshitworkmain/neurobridgeai-platform/actions), the run "Tests" gets a second job, **deploy**, which starts when the tests have passed.

- **The server is stopped:** the job starts it, updates it and stops it again, which costs less than a cent. So the site is always up to date when you start it.
- **Switch it off:** delete the variable `AWS_DEPLOY_ROLE`.
- **A new server:** run the script again and change `AWS_INSTANCE`.

## When something is wrong

| What | Command on the server |
|---|---|
| The server's messages | `sudo journalctl -u neurobridge -n 50` |
| The speech service's messages | `sudo journalctl -u neurobridge-speech -n 50` |
| HTTPS or the website | `sudo journalctl -u caddy -n 50` |
| Why it stopped by itself | `sudo journalctl -u neurobridge-sleep -n 20` |
| The DuckDNS name | `sudo journalctl -u neurobridge-name -n 20` |
| Memory and disk | `free -h` and `df -h /` |
| Start everything again | `sudo systemctl restart neurobridge neurobridge-speech caddy` |
| Run without the speech service, to save about 1 GB of memory | `NO_SPEECH=1 bash deploy/aws/setup.sh YOUR-NAME.duckdns.org` |

To remove it all: terminate the instance `neurobridge`. Its disk goes with it.
