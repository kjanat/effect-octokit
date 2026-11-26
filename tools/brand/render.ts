import { Effect, FileSystem } from 'effect';
import { runCommand, runMain } from '../runtime.ts';

import { join, resolve } from 'node:path';
const cwd = resolve(import.meta.dirname, '../../site/public/brand');
const fontDir = process.env.FONT_DIR ?? '/usr/share/fonts/truetype/dejavu';
const mono = join(fontDir, 'DejaVuSansMono.ttf');
const bold = join(fontDir, 'DejaVuSans-Bold.ttf');
const filter = `[0:v]scale=2200:-1,zoompan=z='1.03+0.0013*on':x='iw-iw/zoom':y='(ih-ih/zoom)/2':d=144:s=960x540:fps=24,
drawbox=x=0:y=0:w=iw*0.575:h=ih:color=0x020916@0.79:t=fill,
drawbox=x=42:y=59:w=32:h=3:color=0x80f5d8:t=fill,
drawtext=fontfile='${mono}':text='EFFECT / OCTOKIT':fontcolor=0x80f5d8:fontsize=14:x=42:y=77,
drawtext=fontfile='${bold}':text='REQUEST.':fontcolor=white:fontsize=58:x='42+16*exp(-8*t)':y=190:enable='lt(t,1.35)',
drawtext=fontfile='${bold}':text='STREAM.':fontcolor=0x80f5d8:fontsize=64:x='42+16*exp(-8*(t-1.35))':y=190:enable='between(t,1.35,2.55)',
drawtext=fontfile='${bold}':text='INTERRUPT.':fontcolor=white:fontsize=58:x='42+16*exp(-8*(t-2.55))':y=190:enable='between(t,2.55,3.65)',
drawtext=fontfile='${bold}':text='effect-':fontcolor=white:fontsize=74:x=40:y=145:enable='gte(t,3.65)',
drawtext=fontfile='${bold}':text='octokit':fontcolor=0x80f5d8:fontsize=74:x=40:y=220:enable='gte(t,3.65)',
drawtext=fontfile='${mono}':text='GITHUB SDK   /   EFFECT NATIVE':fontcolor=0xc2d6df:fontsize=13:x=42:y=468,
drawbox=x=42:y=492:w=215:h=1:color=0x80f5d8:t=fill,setsar=1[v]`;
const gif = filter
	.replace('1.03+0.0013*on', '1.08')
	.replace(
		'setsar=1[v]',
		'setsar=1,fps=10,scale=600:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=bayer:bayer_scale=4[v]',
	);
runMain(
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem;
		const work = yield* fs.makeTempDirectoryScoped({ directory: cwd, prefix: '.render-' });
		const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', 'medusa.webp'];
		yield* runCommand(
			'ffmpeg',
			[
				...args,
				'-filter_complex',
				filter,
				'-map',
				'[v]',
				'-an',
				'-c:v',
				'libx264',
				'-preset',
				'medium',
				'-crf',
				'23',
				'-pix_fmt',
				'yuv420p',
				'-movflags',
				'+faststart',
				join(work, 'intro.mp4'),
			],
			{ cwd },
		);
		yield* runCommand(
			'ffmpeg',
			[
				...args,
				'-filter_complex_threads',
				'1',
				'-filter_complex',
				gif,
				'-map',
				'[v]',
				'-loop',
				'0',
				join(work, 'intro.gif'),
			],
			{ cwd },
		);
		for (const file of ['intro.mp4', 'intro.gif']) yield* fs.rename(join(work, file), join(cwd, file));
	}),
);
