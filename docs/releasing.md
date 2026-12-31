# Releasing

For maintainers. A release is a version tag: the workflow [release.yml](../.github/workflows/release.yml) builds the tarball from it, runs every check but the browser tests, waits for an approval and sends the file to npm. No npm token is stored anywhere.

**The first version is an exception.** npm accepts a trusted publisher only for a package that exists, so `0.1.0` is [published by hand](#the-first-version).

## Settings, once

### On GitHub

1. **The environment `npm-publish`** (Settings, Environments). It has to be there before the first tag: a job that names a missing one creates it without protection.
   - Required reviewers: the maintainers. With only one, leave "Prevent self-review" off.
   - Deployment branches and tags: selected, with the tag rule `v*` and no branch.
   - No secrets.
2. **A ruleset for the tags `v*`** (Settings, Rules): nobody may move or delete one, not even an administrator.

### On npm

1. **Two-factor sign-in** for the account of each maintainer.
2. **The trusted publisher**, on the page of the package: Settings, Trusted publishing, Add trusted publisher, GitHub Actions. npm does not check the values when they are saved, and capitals count:

   | Field | Value |
   | :--- | :--- |
   | Organization or user | `noruzzamans` |
   | Repository | `zenlightbox` |
   | Workflow filename | `release.yml` |
   | Environment name | `npm-publish` |
   | Allowed actions | also `npm publish`; without it only a staged publish is allowed |

   **Do this on the day of the second release.** A new entry expires when nothing is published with it within two days. Then delete it and add it again.
3. **After the first release from the workflow:** Settings, Publishing access, "Require two-factor authentication and disallow tokens".

## A release

1. **A pull request** puts the date into the entry of the version in `CHANGELOG.md`: `## [0.1.1] - 2027-01-31`. The `version` in `package.json` has to be the same. [manual-checks.md](manual-checks.md) says which checks by hand come before.
2. **A rehearsal:** after the merge, start the workflow "Release" by hand on `main`. It does everything but publish.
3. **The tag,** on the merged commit:

   ```sh
   git switch main
   git pull
   git tag v0.1.1
   git push origin v0.1.1
   ```

4. **Look at the run.** Its summary names the file, the SHA-256 and the commit. "Check Package Contents" lists each file with its size.
5. **Approve** the job "Publish to npm": Review deployments, `npm-publish`.
6. **Look at the page on npm:** the version, the readme, and the section "Provenance" with this repository and the commit.

The next change that a user can notice raises the `version` and opens a new entry in the changelog.

## The first version

Steps 1 to 4 are the same, with `v0.1.0`. In the pull request of step 1, the readme also loses the line that the package is not on npm yet. Then:

1. **Reject** the job "Publish to npm". npm would refuse it.
2. Download the artifact `zenlightbox-tarball` from the page of the run and unpack it.
3. Compare the file with the SHA-256 of the summary, and publish exactly this file:

   ```sh
   shasum -a 256 zenlightbox-0.1.0.tgz
   npm login
   npm publish ./zenlightbox-0.1.0.tgz --access public
   ```

This version has no section "Provenance", because it was not published from a workflow. Every later one has.

## When something goes wrong

- **A check fails before the approval:** nothing is published. Mend it in a pull request. The tag stays where it is, so the mended version gets the next number.
- **"Publish to npm" fails with `ENEEDAUTH` or 404:** npm did not accept the workflow. Compare each field of the trusted publisher, and see whether the entry has expired. Then start only this job again.
- **A bad version is on npm:** say what to use instead, then release the next patch version.

  ```sh
  npm deprecate zenlightbox@0.1.1 "Does not close on Escape. Use 0.1.2 or later."
  ```

**Never unpublish a version, and never move or delete a tag.** Somebody may have it already, and npm never takes the same number again.

## What npm asks for

Read on 2026-12-31 in the documentation of npm.

| Question | Answer | Source |
| :--- | :--- | :--- |
| Which versions does trusted publishing need? | npm 11.5.1 and Node 22.14.0. Node 22 comes with npm 10, so the job "Publish to npm" uses an exact version of Node 24 | [Trusted publishers](https://docs.npmjs.com/trusted-publishers) |
| Can a name without a version have a trusted publisher? | No: the package has to exist | [npm trust](https://docs.npmjs.com/cli/v11/commands/npm-trust) |
| What about a staged publish? | It takes a new name, but puts a public placeholder `0.0.0-stage` there first. We do not want one | [Staged publishing](https://docs.npmjs.com/staged-publishing) |
| What does `repository.url` have to be? | The address of this repository, with the same capitals. `package.json` has it | [Trusted publishers](https://docs.npmjs.com/trusted-publishers) |
| Where may the job run? | On a runner of GitHub, not on one of our own | [Trusted publishers](https://docs.npmjs.com/trusted-publishers) |
