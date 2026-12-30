'use strict';

const chai = require('chai');
const expect = chai.expect;
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const exec = require('child_process').execSync;

function expectNonZeroExit(config, prepareRoot = () => {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mrs-developer-'));
  try {
    prepareRoot(root);
    fs.writeFileSync(
      path.join(root, 'mrs.developer.json'),
      JSON.stringify(config),
    );

    const result = spawnSync(
      process.execPath,
      [path.resolve(__dirname, '../src/command.js'), '--no-config'],
      { cwd: root, encoding: 'utf8' },
    );

    expect(result.error).to.be.undefined;
    expect(result.signal).to.be.null;
    expect(result.status).to.not.equal(0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

describe('command', () => {
  beforeEach(async () => {
    await exec('./test/test-setup.sh');
  });

  it('exits with a non-zero code when cloning a repository fails (issue #91)', () => {
    expectNonZeroExit({
      example: {
        output: './',
        url: path.resolve('./test/fake-remote/repo1'),
        tag: 'this-tag-does-not-exist',
        filterBlobs: true,
      },
    });
  });

  it('exits with a non-zero code when opening a repository fails (issue #91)', () => {
    expectNonZeroExit(
      {
        example: {
          output: './',
          url: path.resolve('./test/fake-remote/repo1'),
        },
      },
      (root) => fs.mkdirSync(path.join(root, 'example')),
    );
  });

  it('exits with a non-zero code when checking out a branch fails (issue #91)', () => {
    expectNonZeroExit({
      example: {
        output: './',
        url: path.resolve('./test/fake-remote/repo1'),
        branch: 'this-branch-does-not-exist',
      },
    });
  });

  it('exits with a non-zero code when checkout is aborted for local changes (issue #91)', () => {
    expectNonZeroExit(
      {
        example: {
          output: './',
          url: path.resolve('./test/fake-remote/repo1'),
          branch: 'staging',
        },
      },
      (root) => {
        const repositoryPath = path.join(root, 'example');
        execFileSync(
          'git',
          [
            'clone',
            '--branch',
            'main',
            path.resolve('./test/fake-remote/repo1'),
            repositoryPath,
          ],
          { stdio: 'ignore' },
        );
        fs.writeFileSync(
          path.join(repositoryPath, 'file1.txt'),
          'local change\n',
        );
      },
    );
  });

  afterEach(async () => {
    await exec('./test/test-clean.sh');
  });
});
