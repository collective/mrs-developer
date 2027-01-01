'use strict';

const chai = require('chai');
const { resolve } = require('path');
const { pathToFileURL } = require('url');
const developer = require('../src/index.js');
const expect = chai.expect;
const exec = require('child_process').execSync;
const { simpleGit } = require('simple-git');
const remotePath = resolve('./test/fake-remote/repo1');
const remoteUrl = pathToFileURL(remotePath).href;

describe('checkoutRepository', () => {
  beforeEach(async () => {
    await exec('./test/test-setup.sh');
    developer.getRepoDir('./test');
  });

  it('clones the repository locally and checkout the proper branch', async () => {
    await developer.checkoutRepository(
      'repo1',
      './test/src/develop',
      {
        url: './test/fake-remote/repo1',
        branch: 'staging',
      },
      {},
    );
    const repo = await developer.openRepository(
      'repo1',
      './test/src/develop/repo1',
    );
    const status = await repo.status();
    expect(status.current).to.be.equal('staging');
    const commits = await repo.log();
    expect(commits.latest.message).to.be.equal('Modify file 1');
  });

  it('keeps only the filtered branch history at first and can fetch the default branch later', async () => {
    const remote = simpleGit(remotePath);
    await remote.addConfig('uploadpack.allowFilter', 'true');
    const settings = {
      url: remoteUrl,
      branch: 'staging',
      filterBlobs: true,
    };
    await developer.checkoutRepository('repo1', './test/src/develop', settings);

    const repo = simpleGit('./test/src/develop/repo1');
    expect(await repo.revparse(['--abbrev-ref', 'HEAD'])).to.equal('staging');
    expect((await repo.branch(['-r'])).all).to.deep.equal(['origin/staging']);
    expect(await repo.revparse(['HEAD~2'])).to.equal(
      await remote.revparse(['staging~2']),
    );
    const historyBlob = await remote.revparse(['staging^:file1.txt']);
    const objects = await repo.raw([
      'rev-list',
      '--objects',
      '--all',
      '--missing=print',
    ]);
    expect(objects.split('\n')).to.include(`?${historyBlob}`);

    await developer.checkoutRepository(
      'repo1',
      './test/src/develop',
      settings,
      { forceDefaultBranch: true },
    );
    expect(await repo.revparse(['--abbrev-ref', 'HEAD'])).to.equal('main');
  });

  it('can force the default branch in a filtered clone without a second fetch', async () => {
    await developer.checkoutRepository(
      'repo1',
      './test/src/develop',
      { url: './test/fake-remote/repo1', branch: 'staging', filterBlobs: true },
      { forceDefaultBranch: true, noFetch: true },
    );
    const repo = simpleGit('./test/src/develop/repo1');
    expect(await repo.revparse(['--abbrev-ref', 'HEAD'])).to.equal('main');
  });

  it('fetches a newly selected tag even if no branch contains it', async () => {
    const remote = simpleGit(remotePath);
    await remote.addConfig('uploadpack.allowFilter', 'true');
    await remote.raw(['tag', '2.0.0', 'conflicting']);
    await remote.deleteLocalBranch('conflicting', true);
    const settings = { url: remoteUrl, branch: 'staging', filterBlobs: true };
    await developer.checkoutRepository('repo1', './test/src/develop', settings);

    const tag = await developer.checkoutRepository(
      'repo1',
      './test/src/develop',
      { ...settings, tag: '2.0.0' },
    );
    expect(tag).to.equal('2.0.0');
  });

  it('sets separate fetch and push urls correctly', async () => {
    await developer.checkoutRepository(
      'repo1',
      './test/src/develop',
      {
        url: './test/fake-push-remote/repo1',
        https: './test/fake-remote/repo1',
      },
      {
        fetchHttps: true,
      },
    );
    const repo = await developer.openRepository(
      'repo1',
      './test/src/develop/repo1',
    );
    const remotes = await repo.getRemotes(true);
    expect(remotes[0].refs.fetch).to.contain('./test/fake-remote/repo1');
    expect(remotes[0].refs.push).to.contain('./test/fake-push-remote/repo1');
  });

  it('fetchs last changes if repository exists', async () => {
    await developer.cloneRepository(
      'repo1',
      './test/src/develop/repo1',
      './test/fake-remote/repo1',
    );
    await developer.checkoutRepository(
      'repo1',
      './test/src/develop',
      {
        url: './test/fake-remote/repo1',
        branch: 'staging',
      },
      {},
    );

    // now let's make a change in the remote
    await exec('./test/test-add-commit.sh');

    // and checkout
    await developer.checkoutRepository(
      'repo1',
      './test/src/develop',
      {
        url: './test/fake-remote/repo1',
        branch: 'staging',
      },
      {},
    );
    const repo = await simpleGit('./test/src/develop/repo1');
    const commits = await repo.log();
    expect(commits.latest.message).to.be.equal('Modify file 1 again');
  });

  it('does not fetchs last changes if noFetch', async () => {
    await developer.cloneRepository(
      'repo1',
      './test/src/develop/repo1',
      './test/fake-remote/repo1',
    );
    await developer.checkoutRepository('repo1', './test/src/develop', {
      url: './test/fake-remote/repo1',
      branch: 'staging',
    });

    // now let's make a change in the remote
    await exec('./test/test-add-commit.sh');

    // and checkout
    await developer.checkoutRepository(
      'repo1',
      './test/src/develop',
      {
        url: './test/fake-remote/repo1',
        branch: 'staging',
      },
      { noFetch: true },
    );
    const repo = await simpleGit('./test/src/develop/repo1');
    const commits = await repo.log();
    expect(commits.latest.message).to.be.equal('Modify file 1');
  });

  afterEach(async () => {
    await exec('./test/test-clean.sh');
  });
});
