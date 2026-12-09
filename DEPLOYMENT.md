# Dokploy Deployment Guide

This guide explains how to deploy the DolyOutfits POS application using Dokploy.

## Prerequisites

1. A server with Dokploy installed
2. Your Convex deployment URL (from Convex dashboard)
3. Your domain name (optional but recommended)

## Deployment Steps

### 1. Prepare Environment Variables

You'll need the following environment variables:

```bash
# Required
NEXT_PUBLIC_CONVEX_URL=https://your-convex-deployment.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://your-convex-deployment.convex.site
APP_URL=https://your-domain.com
```

### 2. Deploy with Dokploy

#### Option A: Using Docker Compose (Recommended)

1. **Create a new application in Dokploy:**
   - Go to Dokploy Dashboard → Applications → Create Application
   - Choose "Docker Compose" as the source

2. **Connect your Git repository:**
   - Add your Git repository URL
   - Set the branch to deploy (e.g., `main`)

3. **Configure environment variables:**
   - Add all required environment variables in Dokploy's environment section

4. **Deploy:**
   - Click "Deploy" to start the deployment
   - Dokploy will automatically build and deploy your application

To deploy the Convex backend during the Compose build, set `DEPLOY_CONVEX=true` and put `CONVEX_DEPLOY_KEY` in Dokploy's Environment settings. Compose passes the key as a BuildKit secret. Leave `DEPLOY_CONVEX` unset for a frontend-only build. To rerun the Convex step on an otherwise unchanged build, use a no-cache rebuild; Docker does not invalidate the build cache when a secret changes.

#### Option B: Using Dockerfile

1. **Create a new application in Dokploy:**
   - Go to Dokploy Dashboard → Applications → Create Application
   - Choose "Dockerfile" as the source

2. **Connect your Git repository:**
   - Add your Git repository URL
   - Set the branch to deploy (e.g., `main`)

3. **Configure build arguments:**
   - Add build arguments for environment variables that need to be available during build:
     - `NEXT_PUBLIC_CONVEX_URL`
      - `NEXT_PUBLIC_CONVEX_SITE_URL`
      - `APP_URL`

4. **Configure environment variables:**
   - Add runtime environment variables

5. **Deploy:**
   - Click "Deploy" to start the deployment

### 3. Domain Configuration

1. **Add your domain in Dokploy:**
   - Go to your application → Domains
   - Add your domain name
   - Configure SSL (Let's Encrypt is recommended)

2. **Update DNS:**
   - Point your domain to your Dokploy server's IP address

### 4. Convex Configuration

Since Convex is a separate backend service, you need to:

1. **Deploy your Convex functions:**
   ```bash
   npx convex deploy
   ```

2. **Get your Convex deployment URL:**
   - Go to Convex Dashboard → Settings → URL
   - Copy the deployment URL

3. **Set environment variables:**
   - Add `NEXT_PUBLIC_CONVEX_URL` in Dokploy

### 5. Post-Deployment

1. **Verify the deployment:**
   - Check the application logs in Dokploy
   - Test the application functionality

2. **Set up monitoring:**
    - Use `/api/health` on port `3000` for container liveness (already configured in Dockerfile and Compose). Check sign-in separately to verify Convex auth is reachable.
   - Set up alerts if needed

## Environment Variables Reference

| Variable | Description | Required |
|----------|-------------|----------|
| `NEXT_PUBLIC_CONVEX_URL` | Your Convex deployment URL | Yes |
| `NEXT_PUBLIC_CONVEX_SITE_URL` | Your Convex site URL | Yes |
| `APP_URL` | Your application URL | Yes |
| `DEPLOY_CONVEX` | Set to `true` to deploy Convex during the Compose build | No |
| `CONVEX_DEPLOY_KEY` | Build secret for publishing the Convex backend | Only when `DEPLOY_CONVEX=true` |

## Troubleshooting

### Build Failures

1. **Check build logs:**
   - Go to your application → Builds
   - Check the build logs for errors

2. **Common issues:**
   - Missing environment variables
   - Node.js version compatibility
   - Dependency installation failures

### Runtime Issues

1. **Check application logs:**
   - Go to your application → Logs
   - Check for runtime errors

2. **Common issues:**
   - Convex connection issues
   - Missing environment variables
    - Port conflicts

#### Convex auth: `fetch failed`, `EAI_AGAIN`, or `ETIMEDOUT`

Confirm `NEXT_PUBLIC_CONVEX_URL` (`.convex.cloud`) and `NEXT_PUBLIC_CONVEX_SITE_URL` (`.convex.site`) match the same production deployment in the Convex dashboard. Set both as Dokploy build arguments before rebuilding the image.

Run this from the running app container's terminal in Dokploy to test the same outbound network path used by Next.js:

```sh
node -e 'fetch(new URL("/", process.env.NEXT_PUBLIC_CONVEX_SITE_URL), { signal: AbortSignal.timeout(10000) }).then(r => console.log("Convex site HTTP status:", r.status)).catch(e => { console.error(e.cause ?? e); process.exitCode = 1; })'
```

A `404` at `/` is fine for this connectivity check; it still confirms the host answered. `EAI_AGAIN` points to a temporary DNS lookup failure. If the request times out, check outbound HTTPS (TCP 443) and routing from the Docker network. If it works from the Dokploy host but fails from the container, focus on container DNS and egress. Repeat during an incident if the failure is intermittent.

#### Next.js: `Server Reference ID did not match the expected format`

Malformed values such as `x` may come from automated traffic. Check reverse-proxy access logs at the same timestamps before treating these errors as user-facing. If normal browser sessions fail after a rollout, retest in a fresh tab and verify all replicas run the same built image and the proxy/CDN isn't serving stale app responses. For rolling deployments, see [Next.js version skew protection](https://nextjs.org/docs/app/guides/self-hosting#version-skew).

### Performance Optimization

1. **Enable caching:**
   - Dokploy supports build cache
   - Enable it in application settings

2. **Resource limits:**
   - Set appropriate CPU and memory limits
   - Monitor resource usage

## Updates and Maintenance

### Updating the Application

1. **Push changes to your repository**
2. **Trigger a new deployment in Dokploy**
3. **Verify the update**

### Database Backups

Since Convex handles the database, backups are managed by Convex. However, you should:

1. **Regularly export data using the backup feature**
2. **Test restore procedures**

## Security Considerations

1. **Environment Variables:**
   - Never commit sensitive values to Git
   - Use Dokploy's environment variable management

2. **Network Security:**
   - Configure firewall rules
   - Use HTTPS only

3. **Access Control:**
   - Limit Dokploy access to authorized users
   - Use strong passwords

## Support

For issues with:
- **Dokploy:** Check Dokploy documentation
- **Convex:** Check Convex documentation
- **Application:** Check application logs and Convex dashboard
