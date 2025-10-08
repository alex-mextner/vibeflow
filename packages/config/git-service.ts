export class GitService {
	private workingDir: string;
	private pendingCommitMessage: string | null = null;

	constructor(workingDir: string) {
		this.workingDir = workingDir;
	}

	async getDiff(): Promise<string> {
		// Get diff for staged and unstaged changes in configs/
		const proc = Bun.spawn(['git', 'diff', 'HEAD', 'packages/config/configs/'], {
			cwd: this.workingDir,
			stdout: 'pipe',
			stderr: 'pipe',
		});

		const output = await new Response(proc.stdout).text();
		const error = await new Response(proc.stderr).text();

		await proc.exited;

		if (proc.exitCode !== 0) {
			throw new Error(`git diff failed: ${error}`);
		}

		return output;
	}

	async getStatus(): Promise<string> {
		const proc = Bun.spawn(['git', 'status', '--short', 'packages/config/configs/'], {
			cwd: this.workingDir,
			stdout: 'pipe',
			stderr: 'pipe',
		});

		const output = await new Response(proc.stdout).text();
		await proc.exited;

		return output;
	}

	async getFileDiff(filepath: string): Promise<string> {
		// Get diff for specific file relative to HEAD
		// filepath should be relative to git repo root (e.g., "packages/config/configs/xxx.json")
		const proc = Bun.spawn(['git', 'diff', 'HEAD', '--', filepath], {
			cwd: this.workingDir,
			stdout: 'pipe',
			stderr: 'pipe',
		});

		const output = await new Response(proc.stdout).text();
		await proc.exited;

		return output;
	}

	async hasFileChanges(filepath: string): Promise<boolean> {
		const diff = await this.getFileDiff(filepath);
		const hasChanges = diff.trim().length > 0;
		console.log(`🔍 Git diff for ${filepath}:`, hasChanges ? `HAS CHANGES (${diff.length} chars)` : 'NO CHANGES');
		if (hasChanges) {
			console.log(`   First 200 chars: ${diff.substring(0, 200)}`);
		}
		return hasChanges;
	}

	async generateCommitMessage(diff: string): Promise<string> {
		const apiKey = process.env.OPENROUTER_API_KEY;
		if (!apiKey) {
			throw new Error('OPENROUTER_API_KEY not set in environment');
		}

		const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'Authorization': `Bearer ${apiKey}`,
			},
			body: JSON.stringify({
				model: 'openai/gpt-oss-20b:free',
				messages: [
					{
						role: 'system',
						content: 'You are a helpful assistant that generates concise git commit messages. Generate a commit message in format: "type(scope): description" where type is one of: feat, fix, refactor, docs, style, test, chore. Keep it under 72 characters. Respond with ONLY the commit message, nothing else.',
					},
					{
						role: 'user',
						content: `Generate a commit message for this git diff:\n\n${diff}`,
					},
				],
			}),
		});

		if (!response.ok) {
			const error = await response.text();
			throw new Error(`OpenRouter API error: ${error}`);
		}

		const data = await response.json();
		const message = data.choices?.[0]?.message?.content?.trim();

		if (!message) {
			throw new Error('OpenRouter returned empty message');
		}

		return message;
	}

	setPendingCommit(message: string) {
		this.pendingCommitMessage = message;
	}

	getPendingCommit(): string | null {
		return this.pendingCommitMessage;
	}

	clearPendingCommit() {
		this.pendingCommitMessage = null;
	}

	async commit(message: string): Promise<void> {
		// Add configs folder
		const addProc = Bun.spawn(['git', 'add', 'packages/config/configs/'], {
			cwd: this.workingDir,
			stdout: 'pipe',
			stderr: 'pipe',
		});

		await addProc.exited;

		if (addProc.exitCode !== 0) {
			const error = await new Response(addProc.stderr).text();
			throw new Error(`git add failed: ${error}`);
		}

		// Commit with message
		const commitProc = Bun.spawn(['git', 'commit', '-am', message], {
			cwd: this.workingDir,
			stdout: 'pipe',
			stderr: 'pipe',
		});

		const error = await new Response(commitProc.stderr).text();

		await commitProc.exited;

		if (commitProc.exitCode !== 0) {
			throw new Error(`git commit failed: ${error}`);
		}

		this.clearPendingCommit();
	}
}
