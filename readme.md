```bash

  _____  _                       _   _____               ____        _
 |  __ \(_)                     | | |  __ \             |  _ \      | |
 | |  | |_ ___  ___ ___  _ __ __| | | |  | | _____   __ | |_) | ___ | |_
 | |  | | / __|/ __/ _ \| '__/ _` | | |  | |/ _ \ \ / / |  _ < / _ \| __|
 | |__| | \__ \ (_| (_) | | | (_| | | |__| |  __/\ V /  | |_) | (_) | |_
 |_____/|_|___/\___\___/|_|  \__,_| |_____/ \___| \_/   |____/ \___/ \__|


```

<div align="center">
	<img src="https://img.shields.io/badge/DiscordJS-7289da?style=for-the-badge&logo=Discord&logoColor=white" style="margin-right: 10px"></img>
	<img src="https://img.shields.io/badge/prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white" style="margin-right: 10px"></img>
</div>

## Description

Discord bot with several functionalities for web development.
It includes various features ranging from freelance mission notifications to new ad notifications on online sales sites. It also allows for some jokes to lighten the mood on Discord servers, such as "Quoi ?" => "FEUR !".

## Features

### Notifications :

#### Daily command :

Command allowing the configuration of a daily reminder. (agile methodology)

Example :

```bash
# List all daily configured
/daily list

# Configure daily
/daily enabled

# Remove daily
/daily disabled
```

#### Mission command :

If you are freelance and looking for a new mission, this command will allow you to receive the latest available missions based on the keywords you give them.

Example :

```bash
# List all mission notifications configured
/mission list

# Configure mission notification, pass keywords with this syntax : java,python,typescript
/mission enabled

# Remove mission notification
/mission disabled

# Update mission notification
/mission update
```

#### Ads tracker command :

If you want to have notifications of the latest LBC or other announcements you can set it up !!

Example :

```bash
# List all ads trackers notifications configured
/ad-tracker list

# Configure ads trackers ads notification
/ad-tracker enabled

# Remove ads trackers notification
/ad-tracker disabled

# Update ads trackers notification
/ad-tracker update
```

## Development

### Prerequisites

- Node.js
- pnpm
- Docker
- Docker-compose
- Discord bot token
- Discord bot client id
- Discord bot public key
- Discord bot guild id

### Installation

Install dependencies :

```bash
$ pnpm install --frozen-lockfile
```

Create your `.env` file with the following content from the `.env.example` file.
Replace the values with your own.

```bash
$ cp .env.example .env
```

Run your local database with or without PgAdmin :

```bash
# Run database with PgAdmin
$ docker-compose up -d

# Run database without PgAdmin
$ docker-compose up -d postgresql
```

### Running the app

Before running the app, you need to generate the Prisma client.

```bash
$ pnpm db:generate
```

Run the app :

```bash
# development
$ pnpm dev

# production mode
$ pnpm build && pnpm start
```

If you want to run the bot with debug mode, you can run with F5 in VSCode.

### Prisma

```bash
# To generate client
$ pnpm db:generate

# To deploy migration
$ pnpm db:deploy

# To reset migration
$ pnpm db:migrate:reset

# To create only migration
$ pnpm db:migrate:create

# To apply migration
$ pnpm db:migrate:dev
```

## Release

Pushing a semver tag (`2.0.0` or `v2.0.0`) runs the `Release` workflow, which:

1. checks that the tag matches the `version` of `package.json`,
2. builds the Docker image (`linux/amd64`) and pushes it to `ghcr.io/jboucly/discord-scrapping-bot` with the tags `2.0.0`, `2.0`, `2` and `latest`,
3. creates the GitHub release with generated notes.

```bash
# bump the version in package.json (and the CHANGELOG), commit, then:
$ git tag 2.0.0
$ git push origin 2.0.0
```

## Docker image

Create your `.env.prd` file with the following content from the `.env.example` file.

Pull the published image, or build it locally:

```bash
$ docker pull ghcr.io/jboucly/discord-scrapping-bot:latest
# or
$ docker build -t ghcr.io/jboucly/discord-scrapping-bot:latest .
```

Apply the database migrations, then start the container:

```bash
$ docker run --rm --env-file .env.prd --add-host=host.docker.internal:host-gateway ghcr.io/jboucly/discord-scrapping-bot:latest pnpm db:deploy
$ docker run -d --name discord-bot-prd --env-file .env.prd --add-host=host.docker.internal:host-gateway ghcr.io/jboucly/discord-scrapping-bot:latest
```
