# Putting Neurobridge on AWS

One small server in Mumbai runs everything except the database: [Caddy](https://caddyserver.com/) serves the website with HTTPS, the Node server answers `/api`, and the speech service listens on the same machine only. The database and sign-in stay on Supabase. [setup.sh](setup.sh) does the work on the server.

**For trying and showing with made-up details only.** [Running Neurobridge](../../docs/safety/running.md) lists what must be true before a real family joins.

## What it costs

Prices for Mumbai, 29 December 2026, for a server that is always on:

| Part | A month |
|---|---|
| `t3.small`, 2 GB of memory | $16.35 |
| Its public address | $3.65 |
| 20 GB disk (gp3) | $1.82 |
| **Together** | **about $22** |

The AWS free plan gives $100 at sign-up and up to $100 more for the tasks under "Explore AWS" on the console's home page. It ends after 6 months or when the credits are used up, whichever comes first. $100 lasts about four and a half months, and six months need about $131, so do at least two of the tasks. **When the free plan ends, AWS closes the account and the site goes down**, unless you upgrade to the paid plan ([AWS](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans.html)). The records are safe on Supabase.

**All servers of the account share the credits, and when they are used up AWS closes everything in the account, the other sites too.** So with a second site in the account, stop this server when nobody is looking at it: EC2 → Instances → `neurobridge` → Instance state → Stop. Stopped, it costs about $5.50 a month instead of $22, and it keeps its address and files. After Start, the site is back by itself in about two minutes. Billing → Credits shows what is left.

## Steps

Commands for the laptop go in PowerShell, one at a time. Replace `YOUR-IP` and `YOUR-NAME` everywhere.

### 1. Start the server

In the [EC2 console](https://ap-south-1.console.aws.amazon.com/ec2/home?region=ap-south-1#LaunchInstances:), with **Asia Pacific (Mumbai)** at the top right:

- **Name:** `neurobridge`
- **System:** Ubuntu, then **Ubuntu Server 24.04 LTS**, 64-bit (x86)
- **Instance type:** `t3.small`
- **Key pair:** Create new key pair, name `neurobridge`, type ED25519, format `.pem`. The file downloads once. Keep it private.
- **Network settings:** tick all three: SSH traffic from **My IP**, HTTPS traffic from the internet, HTTP traffic from the internet
- **Storage:** 20 GB, gp3
- **Advanced details, Credit specification:** Standard

Press **Launch instance**.

### 2. Give it an address that stays

EC2 → **Elastic IPs** → Allocate Elastic IP address → Allocate. Select it → Actions → Associate Elastic IP address → choose the instance `neurobridge` → Associate. This address is `YOUR-IP`.

### 3. Get a free name

The camera and microphone work only over HTTPS, and HTTPS needs a name. Sign in at [duckdns.org](https://www.duckdns.org), add a name, type `YOUR-IP` in its "current ip" box and press "update ip". One account can hold several names. A name that another site uses must stay as it is, so add a new one. The site will be `https://YOUR-NAME.duckdns.org`.

### 4. Tell Supabase the new address

Supabase → your project → Authentication → URL Configuration. Without this, the links in sign-up and password emails lead to the wrong place.

- **Site URL:** `https://YOUR-NAME.duckdns.org/app`
- **Redirect URLs:** add `https://YOUR-NAME.duckdns.org/app`. Keep `http://localhost:5173/app` for work on the laptop.

### 5. Sign in to the server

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

### 6. Copy the models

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

### 7. Copy the four settings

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

### 8. Set it up

In the **first** window, on the server:

```bash
bash neurobridge/deploy/aws/setup.sh YOUR-NAME.duckdns.org
```

It installs everything, builds the website, brings the database up to date and starts the services, which also start again after a crash or a restart. It ends with `Ready: https://YOUR-NAME.duckdns.org`. If it stops, it says why. Running it again is safe.

### 9. Try it

- `https://YOUR-NAME.duckdns.org/api/v2/health` says `{"ok":true}`.
- **Look around** works without an account.
- Sign in with your own account, and play one game with the camera on a phone.

## Good to know

- **Accounts for others:** Supabase's own email service writes only to members of your Supabase team, at most 2 emails an hour ([Supabase](https://supabase.com/docs/guides/auth/auth-smtp)). So a stranger cannot finish signing up, but can look around. For a teammate, use Supabase → Authentication → Users → Add user, and tick Auto Confirm User. To open sign-up to everyone, first set up an email provider under Authentication → SMTP.
- **One server at a time:** the server on AWS and `node server/index.js` on the laptop use the same database, and the free database takes few connections. Stop the laptop's server while the site is in use, or work with `LOCAL_DATABASE`.
- **The eye model can be downloaded** by anyone who opens the site, because it runs in the browser. It is for non-commercial research and demos. To leave it out, delete `models/gaze` on the laptop before step 6: the app works without following the eyes.
- **SSH stops working** when your home internet gets a new address. EC2 → Security Groups → Edit inbound rules → SSH → My IP.
- **Video calls** between strict networks need a relay server, which this setup does not have.

## Update

After the next section, every push to `main` that passes the tests updates the site. By hand, on the server:

```bash
bash ~/neurobridge/deploy/aws/update.sh
```

It fetches the newest `main` and sets it up. If the new version does not start, the one before comes back by itself. Changes to the database are not undone. Models and `.env` are not in the repository, so after a change copy them again (steps 6 and 7) and run the command above.

## Let GitHub deploy

Once, after the site is live. GitHub then deploys without a stored key and without an open SSH port: it proves with a token that lasts minutes that it is the `main` branch of this repository, and may only start the update above, on this one server.

1. In the AWS console, in the Mumbai region, open **CloudShell** (the `>_` sign at the bottom left) and run:
   ```bash
   git clone --depth 1 https://github.com/harshitworkmain/neurobridgeai-platform neurobridge
   ```
   ```bash
   bash neurobridge/deploy/aws/connect-github.sh
   ```
   If it says that the server has not reported yet, run the command it shows on the server, then the script again.
2. It prints three names with their values. Add them on GitHub under [Settings → Secrets and variables → Actions → Variables](https://github.com/harshitworkmain/neurobridgeai-platform/settings/variables/actions) with **New repository variable**. They are not secret.
3. Push something to `main`. On the [Actions page](https://github.com/harshitworkmain/neurobridgeai-platform/actions), the run "Tests" gets a second job, **deploy**, which starts when the tests have passed.

- **The server is stopped:** the job fails and says so. Start the server, wait two minutes and press "Re-run failed jobs".
- **Switch it off:** delete the variable `AWS_DEPLOY_ROLE`.
- **A new server:** run the script again and change `AWS_INSTANCE`.

## When something is wrong

| What | Command on the server |
|---|---|
| The server's messages | `sudo journalctl -u neurobridge -n 50` |
| The speech service's messages | `sudo journalctl -u neurobridge-speech -n 50` |
| HTTPS or the website | `sudo journalctl -u caddy -n 50` |
| Memory and disk | `free -h` and `df -h /` |
| Start everything again | `sudo systemctl restart neurobridge neurobridge-speech caddy` |
| Run without the speech service, to save about 1 GB of memory | `NO_SPEECH=1 bash deploy/aws/setup.sh YOUR-NAME.duckdns.org` |

To remove it all: terminate the instance `neurobridge`, then release its Elastic IP, which costs money for as long as you hold it.
