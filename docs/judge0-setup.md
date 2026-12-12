# Tekshiruv serveri (Judge0) — maktab kompyuteriga oʻrnatish

Arena oʻquvchi kodini **Judge0 CE** serverida ishga tushiradi. Server maktab kompyuterida
(Docker'da) ishlaydi va internetga **tunnel** orqali chiqariladi. Vercel'dagi ilova unga
`JUDGE0_URL` va `JUDGE0_TOKEN` orqali murojaat qiladi. Yashirin testlar faqat Vercel serveri
va Judge0 orasida yuradi — oʻquvchi brauzeriga hech qachon chiqmaydi.

```
Oʻquvchi brauzeri ──► Vercel (Next.js) ──HTTPS + X-Auth-Token──► Tunnel ──► Maktab kompyuteri: Judge0 (Docker)
```

## 1. Kompyuter talablari

- Doim yoqiq turadigan kompyuter: kamida **4 yadroli protsessor, 8 GB RAM, 30 GB boʻsh disk**, internet.
- Operatsion tizim: **Ubuntu 22.04 LTS** (tavsiya etiladi).
- Kompyuterda **Windows** boʻlsa: **VirtualBox**'da Ubuntu 22.04 Server virtual mashinasi (4 yadro, 6–8 GB RAM) yarating
  va quyidagilarni oʻsha mashinada bajaring.

> **Nega Docker Desktop (Windows) emas?** Judge0 1.13 kodni izolyatsiya qilish uchun *cgroup v1* talab qiladi.
> Windows'dagi WSL2 ning yangi versiyalarida cgroup v1 olib tashlangan — Judge0 u yerda «Internal Error» beradi.

## 2. Ubuntu'da cgroup v1 ni yoqish

```bash
sudo nano /etc/default/grub
# GRUB_CMDLINE_LINUX qatorini shunday qiling:
# GRUB_CMDLINE_LINUX="systemd.unified_cgroup_hierarchy=0"
sudo update-grub
sudo reboot
```

Tekshirish — natija `tmpfs` boʻlishi kerak (`cgroup2fs` emas):

```bash
stat -fc %T /sys/fs/cgroup/
```

## 3. Docker'ni oʻrnatish

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
# Chiqib, qayta kiring (yoki: newgrp docker)
docker run --rm hello-world
```

## 4. Judge0 ni oʻrnatish

```bash
cd ~
wget https://github.com/judge0/judge0/releases/download/v1.13.1/judge0-v1.13.1.zip
unzip judge0-v1.13.1.zip
cd judge0-v1.13.1
```

Uchta tasodifiy maxfiy qiymat yarating (har birini alohida):

```bash
openssl rand -hex 24
```

`judge0.conf` faylini oching (`nano judge0.conf`) va quyidagilarni toʻldiring:

| Oʻzgaruvchi | Qiymat |
|---|---|
| `REDIS_PASSWORD` | 1-tasodifiy qiymat |
| `POSTGRES_PASSWORD` | 2-tasodifiy qiymat |
| `AUTHN_HEADER` | `X-Auth-Token` |
| `AUTHN_TOKEN` | 3-tasodifiy qiymat — bu **JUDGE0_TOKEN** boʻladi |

Ishga tushirish:

```bash
docker compose up -d db redis
sleep 10
docker compose up -d
sleep 5
docker compose ps
```

Tekshirish (`<TOKEN>` — `AUTHN_TOKEN` qiymati):

```bash
curl -s -H "X-Auth-Token: <TOKEN>" http://localhost:2358/languages | head -c 300; echo
curl -s -H "X-Auth-Token: <TOKEN>" -H "Content-Type: application/json" \
  -X POST "http://localhost:2358/submissions?wait=true" \
  -d '{"language_id":71,"source_code":"print(int(input())*2)","stdin":"21"}'
# Javobda "stdout":"42\n" va "status":{"id":3,"description":"Accepted"} boʻlishi kerak
```

Judge0 konteynerlari `restart: always` bilan ishlaydi — kompyuter qayta yoqilganda oʻzi koʻtariladi.

> **Muhim:** 2358-portni routerda tashqariga **ochmang**. Server internetga faqat tunnel orqali chiqadi.

## 5. Tunnel — Judge0 ni internetga chiqarish

### Variant A: ngrok (tez boshlash, domen shart emas)

1. <https://ngrok.com> da roʻyxatdan oʻting. Dashboard → **Your Authtoken** dan tokenni oling.
2. Oʻrnatish va ulash:

   ```bash
   curl -sSL https://ngrok-agent.s3.amazonaws.com/ngrok.asc | sudo tee /etc/apt/trusted.gpg.d/ngrok.asc >/dev/null
   echo "deb https://ngrok-agent.s3.amazonaws.com bookworm main" | sudo tee /etc/apt/sources.list.d/ngrok.list
   sudo apt update && sudo apt install ngrok
   ngrok config add-authtoken <NGROK_AUTHTOKEN>
   ```

3. Dashboard → **Domains** boʻlimidagi bepul doimiy domeningizni koʻring (masalan `abc-xyz.ngrok-free.app`) va sinab koʻring:

   ```bash
   ngrok http --url=https://abc-xyz.ngrok-free.app 2358
   ```

4. Doimiy xizmat sifatida (kompyuter yonganda oʻzi ishga tushadi) — `~/.config/ngrok/ngrok.yml` ga qoʻshing:

   ```yaml
   endpoints:
     - name: judge0
       url: https://abc-xyz.ngrok-free.app
       upstream:
         url: 2358
   ```

   ```bash
   sudo ngrok service install --config ~/.config/ngrok/ngrok.yml
   sudo ngrok service start
   ```

> Bepul ngrok: oyiga **20 000 soʻrov**. Bitta «Tekshirish» taxminan 6–10 soʻrov ishlatadi — oyiga ~2000 ta
> yuborish. Koʻproq kerak boʻlsa — Variant B.

### Variant B: Cloudflare Tunnel (cheklovsiz, oʻz domeningiz kerak)

Domeningiz Cloudflare'ga ulangan boʻlsa:

```bash
curl -L -o cloudflared.deb https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb
sudo dpkg -i cloudflared.deb
cloudflared tunnel login
cloudflared tunnel create judge0
cloudflared tunnel route dns judge0 judge.sizningdomen.uz
```

`~/.cloudflared/config.yml`:

```yaml
tunnel: judge0
credentials-file: /home/<user>/.cloudflared/<TUNNEL_ID>.json
ingress:
  - hostname: judge.sizningdomen.uz
    service: http://localhost:2358
  - service: http_status:404
```

```bash
sudo cloudflared service install
sudo systemctl enable --now cloudflared
```

## 6. Vercel'ga ulash

Vercel → loyiha → **Settings → Environment Variables** (Production), **Sensitive** belgisi bilan:

| Nomi | Qiymat |
|---|---|
| `JUDGE0_URL` | `https://abc-xyz.ngrok-free.app` (yoki `https://judge.sizningdomen.uz`) |
| `JUDGE0_TOKEN` | `judge0.conf` dagi `AUTHN_TOKEN` |

Soʻng **Deployments → … → Redeploy**. Tekshirish: admin sifatida **Arena** sahifasida
«Tekshiruv serveri: **Ishlayapti**» chiqishi kerak.

Til raqamlari standart Judge0 CE 1.13 boʻyicha: Python 71, C++ 54, Java 62, JavaScript 63.
Boshqa versiyada farq qilsa — `JUDGE0_LANG_PYTHON`, `JUDGE0_LANG_CPP`, `JUDGE0_LANG_JAVA`,
`JUDGE0_LANG_JAVASCRIPT` oʻzgaruvchilari bilan almashtiring.

## 7. Muammolar

| Belgi | Sabab va yechim |
|---|---|
| Arena: «Tekshiruv serveri vaqtincha ishlamayapti» | Kompyuter yoki tunnel oʻchiq. `docker compose ps`, `sudo ngrok service status` ni tekshiring |
| Admin sahifasida «Ishlamayapti», `judge_auth` | `JUDGE0_TOKEN` va `AUTHN_TOKEN` mos emas |
| Hamma yuborishlar «Tekshiruv xatosi», Judge0'da `Internal Error` | cgroup v1 yoqilmagan (2-qadam) |
| Java «Ishlash vaqtidagi xato» | Sinf nomi `public class Main` boʻlishi shart |
| Juda sekin | Kompyuter kuchsiz yoki band. `judge0.conf` da `COUNT` (ishchilar soni) ni yadrolar soniga tenglang va `docker compose up -d` |
