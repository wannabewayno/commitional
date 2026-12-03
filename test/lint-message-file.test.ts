import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { expect } from 'chai';
import CommitlintConfigBuilder from './fixtures/CommitlintConfigBuilder.js';
import TestGitRepo from './fixtures/TestGitRepo.js';

// Runs the freshly built CLI (npm run build / npm run test:e2e), never the globally installed one.
const CLI = path.resolve(import.meta.dirname, '../bin/commitional.js');

const NAMESPACES = ['api', 'web', 'infra', 'e2e'];

const SHAPES: { title: string; message: (ns: string) => string }[] = [
  { title: 'single line without trailing newline', message: ns => `[${ns}] test: x` },
  { title: 'single line with one trailing newline', message: ns => `[${ns}] test: x\n` },
  { title: 'single line with scope and one trailing newline', message: ns => `[${ns}] test(item): x\n` },
  { title: 'single line with scope and no trailing newline', message: ns => `[${ns}] test(item): x` },
  { title: 'single line with multiple trailing newlines', message: ns => `[${ns}] test: x\n\n\n` },
  { title: 'single line with CRLF ending', message: ns => `[${ns}] test: x\r\n` },
  { title: 'header and body', message: ns => `[${ns}] test: x\n\nbody\n` },
];

function lint(repo: TestGitRepo, message: string) {
  repo.addFile('COMMIT_EDITMSG', message);
  const result = spawnSync('node', [CLI, 'lint', 'COMMIT_EDITMSG'], { cwd: repo.tempDir, encoding: 'utf-8' });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe('Lint a commit message file against namespace-enum (built CLI)', () => {
  let repo: TestGitRepo;

  beforeEach(() => {
    repo = new TestGitRepo();
    new CommitlintConfigBuilder(repo).namespaceEnum([...NAMESPACES, 'tools/*']).commitAsYaml();
  });

  afterEach(() => repo.teardown());

  for (const ns of NAMESPACES) {
    describe(`[${ns}] with staged files under ${ns}/`, () => {
      for (const { title, message } of SHAPES) {
        it(`accepts ${title}`, () => {
          repo.addFile(`${ns}/file.txt`, 'content', { stage: true });

          const { status, output } = lint(repo, message(ns));

          expect(output).to.not.include('require namespace');
          expect(status).to.equal(0);
        });
      }
    });
  }

  it('still rejects the wrong namespace on a single line with a trailing newline', () => {
    repo.addFile('e2e/file.txt', 'content', { stage: true });

    const { status, output } = lint(repo, '[api] test: x\n');

    expect(status).to.equal(1);
    expect(output).to.include('Changes to files under e2e/** require namespace "[e2e]"');
  });
});
