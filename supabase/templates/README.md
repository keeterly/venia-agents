# VENIA OS auth emails (Build 770)

Paste each file into Supabase → VENIA CC → Authentication → Emails → Templates,
**only after Build 770 is live**. The links point at creator.veniacollection.com
with `token_hash`, which only Build 770 and later know how to open. With an
older build live, these links would land on the sign-in screen and do nothing.

| Supabase template | Subject                        | File            |
|-------------------|--------------------------------|-----------------|
| Reset password    | Set your VENIA OS password     | reset.html      |
| Magic link        | Your VENIA OS sign-in link     | magic-link.html |
| Invite user       | You're invited to VENIA OS     | invite.html     |

Why: Supabase's default emails link to the project's supabase.co address.
A veniacollection.com sender with a bare "reset the password for your user"
email and a token link to another domain is what Gmail flags as phishing
(Dec 10: SPF, DKIM and DMARC all passed and Gmail still flagged it).

Rollback: paste back the defaults saved in the project files
(venia-os-backups/2026-12-10-supabase-email-templates.md).
