// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
	labelChanges,
	pullRequestLabels,
	waitsFor,
} from '../../scripts/labels.mjs';

const file = ( filename: string, additions = 1, deletions = 0 ) => ( {
	filename,
	additions,
	deletions,
} );

describe( 'the labels of a pull request', () => {
	it.each( [
		[ 'fix: close on Escape', 'type: bug' ],
		[ 'feat(zoom): add a button', 'type: enhancement' ],
		[ 'feat!: rename an option', 'type: enhancement' ],
		[ 'Docs: name the option', 'type: documentation' ],
		[ 'perf: load less', 'type: performance' ],
		[ 'refactor: split a file', 'type: architecture' ],
		[ 'ci: pin an action', 'focus: ci-cd' ],
		[ 'build: smaller files', 'focus: ci-cd' ],
		[ 'chore(deps): update a tool', 'focus: ci-cd' ],
		[ 'test: wait for the frame', 'focus: ci-cd' ],
	] )( 'reads the title "%s"', ( title, label ) => {
		expect( pullRequestLabels( title, [ file( 'README.md' ) ] ) ).toEqual( [
			label,
			'size: XS',
		] );
	} );

	it.each( [ 'Close on Escape', 'fixes: a thing', 'constructor: x', '' ] )(
		'gives no type for the title "%s"',
		( title ) => {
			expect( pullRequestLabels( title, [ file( 'README.md' ) ] ) ).toEqual(
				[ 'size: XS' ]
			);
		}
	);

	it.each( [
		[ 'src/core/url.ts', 'area: core' ],
		[ 'src/bind.ts', 'area: core' ],
		[ 'src/styles/tokens.css', 'area: core' ],
		[ 'src/modules/caption.ts', 'area: modules' ],
		[ 'src/embed/parse.ts', 'area: modules' ],
		[ 'src/styles/video.css', 'area: modules' ],
		[ 'src/zoom/math.ts', 'area: zoom' ],
		[ 'src/modules/zoom.ts', 'area: zoom' ],
		[ 'src/styles/zoom.css', 'area: zoom' ],
		[ 'src/engines/swiper.ts', 'area: engine' ],
		[ 'scripts/build.mjs', 'focus: ci-cd' ],
		[ '.github/workflows/ci.yml', 'focus: ci-cd' ],
	] )( 'knows the area of %s', ( filename, label ) => {
		expect( pullRequestLabels( '', [ file( filename ) ] ) ).toEqual( [
			label,
			'size: XS',
		] );
	} );

	it( 'gives each area once', () => {
		expect(
			pullRequestLabels( 'ci: a', [
				file( 'scripts/a.mjs' ),
				file( 'src/zoom/a.ts' ),
				file( 'src/zoom/b.ts' ),
				file( 'src/bind.ts' ),
				file( 'tests/unit/a.spec.ts' ),
			] )
		).toEqual( [ 'focus: ci-cd', 'area: zoom', 'area: core', 'size: XS' ] );
	} );

	it.each( [
		[ 0, 'XS' ],
		[ 9, 'XS' ],
		[ 10, 'S' ],
		[ 49, 'S' ],
		[ 50, 'M' ],
		[ 249, 'M' ],
		[ 250, 'L' ],
		[ 999, 'L' ],
		[ 1000, 'XL' ],
	] )( 'gives %i changed lines the size %s', ( lines, size ) => {
		const deletions = Math.floor( lines / 2 );
		expect(
			pullRequestLabels( '', [
				file( 'README.md', lines - deletions, deletions ),
				file( 'package-lock.json', 5000, 5000 ),
			] )
		).toEqual( [ `size: ${ size }` ] );
	} );
} );

describe( 'the change of the labels', () => {
	it( 'replaces a size and leaves what a person set', () => {
		expect(
			labelChanges(
				[ 'size: S', 'type: bug', 'help wanted', 'area: zoom' ],
				[ 'type: enhancement', 'size: M' ]
			)
		).toEqual( {
			add: [ 'type: enhancement', 'size: M' ],
			remove: [ 'size: S' ],
		} );
	} );

	it( 'does nothing the second time', () => {
		expect(
			labelChanges( [ 'type: bug', 'size: S' ], [ 'type: bug', 'size: S' ] )
		).toEqual( { add: [], remove: [] } );
	} );
} );

describe( 'the issues that an issue waits for', () => {
	it.each( [
		[ '> **Waits for #33.** It can start when that is merged.', [ 33 ] ],
		[
			'> **Waits for #36 and #37.** It can start when both are merged.\r\n\r\n## Why\r\n\r\n#5',
			[ 36, 37 ],
		],
		[ '## Why\n\nIt waits for #33.', [] ],
		[ '## Why\n\n> **Waits for #33.** It can start.', [] ],
		[ '', [] ],
		[ null, [] ],
	] )( 'reads %j', ( body, numbers ) => {
		expect( waitsFor( body ) ).toEqual( numbers );
	} );
} );
