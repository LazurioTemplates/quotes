# Adopting Quotes into an Organization

This is the procedure an agent follows when a person chooses "Přidat do
Organizace" for Quotes in the Lazurio Marketplace, or asks for it in Chat. It
follows LazurioPlatform
[`docs/marketplace.md`](https://github.com/Lazurio/LazurioPlatform/blob/main/docs/marketplace.md)
and the [Module Standard](https://github.com/Lazurio/LazurioPlatform/blob/main/docs/module-standard.md).

The brief names the **release** (tag and full commit, as the Marketplace
registry records them), the **target Organization**, the **start** (`empty`:
the settings and two categories, no price list; `sample`: the fictional
company Example with its price list, customers and quotes) and the
**language** of the start (`cs` or `en`). When the brief does not name the
language, take the person's (the `locale` of the Folder's profile, the
language you speak with them); when it does not name the start, ask.

**Nothing is merged, published, granted, started or sent without the
person's explicit instruction.** The agent prepares pull requests and
requests; every merge, every publish of data and every access change is the
person's Publication. Where the person's rights do not reach, the agent
prepares a request for whoever may do it and goes on with the rest.

## 1. Check rights, name and compatibility

Do all of this live, before showing a plan.

1. **Who acts.** `gh api user --jq .login` is the person's login. Creating an
   Organization's Module needs an active Owner of the Organization:
   `gh api orgs/<Org>/memberships/<login> --jq .role` is `admin`. Otherwise
   prepare a request for an Owner
   (`gh api --paginate "orgs/<Org>/members?role=admin" --jq '.[].login'`): an issue in
   the Organization's root repository with the plan below, assigned to them.
2. **The release.** Compare it with the brief. Releases are annotated tags,
   so ask for the commit the tag points to, its peeled ref:
   `git ls-remote https://github.com/LazurioTemplates/quotes 'refs/tags/<tag>^{}'`
   must print the recorded commit (asking for `refs/tags/<tag>` alone gives
   the tag object, not the commit). A mismatch, or no line, stops the
   adoption.
3. **Name collision.** The slug is `quotes`. Look in the Organization's
   `modules.manifest.json` for a slot with that slug or path, and on GitHub for
   `<Org>/quotes` and `<Org>/quotes-data`.
   - Nothing there: go on with the slug `quotes`.
   - The Organization already runs Quotes (an adoption of this template): this
     is not a new adoption. Take the release as an update
     ([`extending.md`](extending.md), "Taking a template release") and tell
     the person.
   - An unrelated Module or repository has the name (an Organization's own
     price list or offers): tell the person what exists and agree another
     slug with them (for example `nabidky`); use it below for the Module and
     its `<slug>-data` repository. Never overwrite or merge into it.
4. **Compatibility.** The Organization's Environments run a LazurioPlatform
   release that knows `start_script` and `build_output` (v0.1.11 or newer);
   Lazurio provides Bun.
5. **Teams the command accepts.** `lazurio module create` takes a Team only
   when the root's `lazurio.organization.json` declares it (`teams[].slug`,
   otherwise `unknown_team`), GitHub has a Team under the slug its
   `forge_binding.team.asserted_slug` names, or under its own slug without a
   binding (otherwise `team-not-on-github`), and that Team's id is the
   binding's `forge_binding.team.id` (otherwise `team-binding-mismatch`).
   Read both sides, every page of the GitHub list:

   ```bash
   jq -r '.teams[] | [.slug, (.forge_binding.team.asserted_slug // .slug), (.forge_binding.team.id // "")] | @tsv' lazurio.organization.json
   gh api --paginate orgs/<Org>/teams --jq '.[] | [.slug, (.id | tostring)] | @tsv'
   ```

   Offer the person only a declared Team whose GitHub slug is in the list
   and, where the binding names an id, has that id. Recommend first the one
   the root marks `"default": true`, when it qualifies, and say in plain
   words what a Team is here: the group of people who get access to the
   Module and its data. When none qualifies,
   stop before the plan and tell the person which Team is missing or bound
   to another id: an Owner creates the Team or corrects the binding in the
   root; this adoption changes neither.
6. **Who approves the pull requests.** The adoption ends with three pull
   requests and the person merges them: the root's slot (into the root's
   default branch), the Module (into `main` of the new `<Org>/<slug>`) and
   the data (into `v3` of `<Org>/<slug>-data`). For each target read the
   approvals it requires and who may give them. Two things answer that,
   and the plan names both: what GitHub enforces, and what the
   Organization's own working rules require (its root's `AGENTS.md`,
   `CONTRIBUTING.md`, `CODEOWNERS` and any review procedure they point to),
   which hold even where GitHub enforces nothing. First the Organization's
   GitHub plan (`gh api orgs/<Org> --jq .plan.name`): on `free`, private
   repositories have no rulesets and no branch protection, and GitHub
   answers a ruleset question with 403 "Upgrade to GitHub Team…". That is
   no missing right and it settles only that GitHub enforces no approval
   there; whether a review is still required comes from the working rules.
   Then the rules GitHub enforces:

   ```bash
   # the root's default branch: rulesets and classic branch protection
   gh api repos/<Org>/<root>/rules/branches/<default> --jq '.[] | select(.type == "pull_request") | .parameters'
   gh api repos/<Org>/<root>/branches/<default>/protection --jq '.required_pull_request_reviews' # 404: none
   # the Organization's rulesets, which also reach repositories created later
   gh api --paginate orgs/<Org>/rulesets --jq '.[].id'
   gh api orgs/<Org>/rulesets/<id> --jq '{enforcement, target, conditions, pull_request: [.rules[] | select(.type == "pull_request") | .parameters]}'
   # who could approve in the root: write access, and CODEOWNERS when code owners must review
   gh api --paginate repos/<Org>/<root>/collaborators --jq '.[] | select(.permissions.push) | .login'
   ```

   A ruleset counts for a target when it is `active` and its `conditions`
   (`repository_name` include and exclude, `ref_name` include and exclude,
   `~DEFAULT_BRANCH`, `~ALL`) match the target's repository and branch; the
   Module and its data repository do not exist yet, so match their names
   `<slug>` and `<slug>-data` and the branches `main` and `v3`.
   `required_approving_review_count` above 0 means someone other than the
   author approves, and GitHub never counts the author's own approval;
   `require_code_owner_review` means one of the code owners. The new
   repositories' possible reviewers are the Organization's Owners and the
   members of the Teams chosen in step 1.5.

   In the plan, say per target what GitHub enforces, what the
   Organization's working rules require, and who could approve.
   When the person is the only one who could (the Organization's only Owner,
   no other member with write access or among the code owners), say so now,
   not at the third pull request, and ask whom to ask; when the Organization
   has no one, the pull request waits until it adds someone. When a target's
   requirement cannot be established yet (a ruleset whose conditions you
   cannot match with certainty, a 403 or 404 that names missing rights, not
   an upgrade), say exactly that in the plan and read the rules again once
   the repository exists, before asking the person to merge. Where missing
   rights keep you from the rules, prepare a request to someone who has
   them (an Owner) for the access or an authoritative answer, as for every
   right that does not reach; never invent the rules you could not read.
   A free plan's 403 is no such case and needs no request. Never promise a reviewer you have not found,
   and never propose a bypass, an exception in the rules or merging without
   the review.

## 2. Show the plan and wait for confirmation

Show the person, in their language and in a few lines:

- the release (version, tag, commit) and that its code runs in the
  Organization's Environments (`bun install`, the tests, the App);
- the two private repositories that will be created: `<Org>/<slug>` and
  `<Org>/<slug>-data`;
- the Teams that get access, chosen with the person from those step 1.5
  found both declared and on GitHub, never guessed;
- per pull request (root, Module, data) what approval it requires and who
  could give it (step 1.6), or that it cannot be established yet;
  when the person is the only one who could, whom they will ask;
- the start and its language;
- for the `empty` start: the Organization's details a quote prints (name,
  company ID, VAT ID, address, e-mail, phone, web, bank account). Take them
  from the person or the Organization's own records they point you to, never
  guess them; whatever is missing stays a placeholder, and the App's check
  lets no quote go out until someone fills it in under Nastavení / Settings;
- the pull requests that will wait for them.

Go on only after the person confirms this plan.

## 3. Create the Module and its data repository

From a task worktree of the Organization's root repository:

```bash
lazurio module create <Org>/<slug> --stack vite-react --teams <team,team> --data --dry-run
lazurio module create <Org>/<slug> --stack vite-react --teams <team,team> --data --confirm <plan>
```

This creates the private Module repository with the scaffold, the private data
repository `<slug>-data` on branch `v3` (initialised by `repository-db init`),
and declares both slots in the root worktree. The root's pull request is the
person's to merge.

## 4. Merge the release into the Module

In a worktree of the new Module, on a branch:

```bash
git fetch https://github.com/LazurioTemplates/quotes.git "refs/tags/<tag>"
test "$(git rev-parse 'FETCH_HEAD^{commit}')" = "<commit>"
git merge --allow-unrelated-histories --no-ff --no-commit <commit>
```

The template's tree wins everywhere except the Organization's identity:

| File | Keep from the scaffold | Take from the template |
| --- | --- | --- |
| `lazurio.module.json` | `id`, `company`, `port_leases` | `apps`, `default_app` (both `app/v3/package.json`) |
| `app/v3/package.json` | `lazurio.runtime`: `id`, `company`, `module` | everything else: scripts, exact dependencies, `packageManager`, `title`, `description`, `dev_script`, `start_script`, `build_script`, `build_output`, the listener `app` with health `/healthz`, `preparation` |
| `app/v3/bun.lock`, `biome.json`, `tsconfig.json`, `vite.config.ts`, `src/`, `tests/`, `seed/` | | the template's |
| `.github/workflows/` | | the template's |
| `README.md`, `AGENTS.md` | | the template's; add a section "This Organization's copy" at the end of `AGENTS.md` |
| `.gitignore` | | the template's (it ignores `/db/`) |

Remove every file under `app/v3/` that only the scaffold had, whatever the
Lazurio release created (an `index.html`, `src/App.tsx`, `src/greeting.ts`,
`src/server.ts`, `src/app-server.ts`, `src/agent-tools.ts`,
`tests/store-contract.test.ts`, `seed/.gitkeep` and others): anything the
release does not have would still run in the Module's checks against the
template's code. In the Module's root, after the merge and before its commit:

```bash
git ls-files app/v3 | while IFS= read -r file; do
  git cat-file -e "<commit>:$file" 2>/dev/null || git rm -q -f -- "$file"
done
```

`git status` then shows no file under `app/v3/` that the release lacks. Then
set the Organization's identity:

- `app/v3/config/data-repository.json`: the `remote` of `<Org>/<slug>-data`
  exactly as `db/repository-db.yaml` names it, `branch: v3`;
- `app/v3/src/instance/brand.ts`: the Organization's display name;
- `AGENTS.md`, section "This Organization's copy": who reviews, where its data
  lives, its own pricing rules (a usual markup, a minimum margin, who may give
  a discount), so the skills follow them;
- the design system: when the Organization has adopted and released its own
  design system, change the dependency in `app/v3/package.json` to
  `"design-system": "git+ssh://git@github.com/<Org>/design-system.git#v<version>"`
  and run `bun install` (commit `bun.lock`); otherwise keep
  `github:LazurioTemplates/design-system#v3.1.0` and tell the person their
  quotes print in the example brand until they have their own. A private
  design system may not install in the Module's CI
  (Lazurio/LazurioPlatform#915): when the CI fails at `bun install` for
  it, say so in the pull request and run `bun run check` on the
  Environment; when it installs, nothing more is needed. Both pins pass the Module's tests
  (`tests/design-system.test.ts`) as long as they name a released tag
  `v<major>.<minor>.<patch>` and `bun.lock` matches it;
- keep `LICENSE` and `NOTICE.md`: MIT requires the notices.

The template's own contract in `tests/template.test.ts` (the placeholder
identity, its public design system pin, the proposed first release and the
Marketplace screenshots) is skipped as soon as `company` in
`lazurio.module.json` is the Organization's; the module contract next to it
keeps running.

Commit the merge, then check that the release stays an ancestor; this is what
lets later releases arrive as ordinary merges:

```bash
git merge-base --is-ancestor <commit> HEAD
cd app/v3 && bun install --frozen-lockfile && bun run check && bun run build
```

Push the branch and open a pull request in the Module. Do not merge it.

## 5. Prepare the data repository

In a worktree of `<Org>/<slug>-data`, on a branch from `v3`:

- copy `templates/data-repo/` of the release: `schemas/`, `scripts/`,
  `.github/`, `package.json` (the Bun its CI uses), `.gitignore`, `README.md`
  and `AGENTS.md`;
- in `repository-db.yaml` keep `app` and `data_repo` as `lazurio module
  create` wrote them and take `schema`, `layout`, `generated_manifest` and
  `validate` from the template;
- copy the start into `data/`: `app/v3/seed/<cs|en>/<empty|sample>/` of the
  release becomes `data/` (`settings/`, `categories/`, `items/`, `customers/`,
  `quotes/`). Its settings name the language (`record.language`), which the
  App speaks while Lazurio does not hand it the person's (LazurioPlatform#909);
- for the `empty` start, put the Organization's details the person gave you
  into `data/settings/settings.yaml` (`record.supplier`) and leave the rest as
  placeholders; the number format, VAT rates, validity and texts can stay as
  they are or follow what the person said;
- run `bun scripts/validate.ts` there and, with the Module's worktree pointing
  `db/` at this branch, `bun run validate:db` in `app/v3` (the rules across
  records); push and open a pull request into `v3`.

## 6. After the person merges

- `lazurio module start <Org>/<slug>`, then open the App by its `runtime.url`
  and check the main path: the price list, a new quote from the price list,
  its totals, the print page, a change of its state, all saved as a draft.
  Publishing that draft is a Publication into the Organization's data: only on
  the person's instruction, otherwise return it in "Koncept a publikování".
- **Last step: access of Teams.** Set or confirm which Teams reach the Module
  and its data the same way as for every Module, in the Organization overview
  (Přehled Organizace) of Lazurio. The Marketplace has no access list of its
  own. Change access only on the person's instruction.

## Handoff

Tell the person, with links: the root pull request (slots), the Module pull
request, the data pull request, what each waits for and who decides it, the
last step that stays open until they do it, the access of Teams in Přehled
Organizace (section 6), the
Organization's details still left as placeholders, and any request prepared
for someone with more rights.

### Getting started with the person

Once the data pull request is merged, the overview of the App shows Getting
started: the steps of [`getting-started.json`](getting-started.json) (your
company, price list, customers, the first quote, mail and the agent), each
ticked off by the data. Walk the person through the same steps, in their
language, one at a time, and only as far as they want now:

1. Say what the step needs, from the step's `text`.
2. Take what you can from the Organization's own sources (its website, ARES,
   the files the person uploaded to Files in Lazurio, a supplier's price
   list). What you cannot find, ask for with the question tool; never invent a
   company's details, a price, a customer or a quote.
3. Prepare the change as a draft of the App (or an import with its preview),
   show it, and publish only on the person's word. An e-mail with a quote
   stays a draft in the person's mail; sending it is always their step.

The step "Mail and your agent" needs the person's mail connected in Lazurio
(Integrations); when it is not, send them the link to its card and go on
with the other steps.
