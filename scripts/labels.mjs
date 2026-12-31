/**
 * The rules for the labels that nobody has to set by hand. The workflow
 * `labels.yml` reads from GitHub what these functions need, and applies what
 * they return.
 */

export const BLOCKED = 'status: blocked';

/** @type {Map<string | undefined, string>} */
const TITLES = new Map( [
	[ 'fix', 'type: bug' ],
	[ 'feat', 'type: enhancement' ],
	[ 'docs', 'type: documentation' ],
	[ 'perf', 'type: performance' ],
	[ 'refactor', 'type: architecture' ],
	[ 'ci', 'focus: ci-cd' ],
	[ 'build', 'focus: ci-cd' ],
	[ 'chore', 'focus: ci-cd' ],
	[ 'test', 'focus: ci-cd' ],
] );

// The first pattern that fits a file decides.
/** @type {[ RegExp, string ][]} */
const FOLDERS = [
	[ /^src\/zoom\/|^src\/(?:modules|styles)\/zoom\./, 'area: zoom' ],
	[ /^src\/engines\//, 'area: engine' ],
	[ /^src\/styles\/(?:core|tokens|index)\.css$/, 'area: core' ],
	[ /^src\/(?:modules|embed|styles)\//, 'area: modules' ],
	[ /^src\//, 'area: core' ],
	[ /^(?:\.github|scripts)\//, 'focus: ci-cd' ],
];

// Each size ends below this number of changed lines.
/** @type {[ number, string ][]} */
const SIZES = [
	[ 10, 'size: XS' ],
	[ 50, 'size: S' ],
	[ 250, 'size: M' ],
	[ 1000, 'size: L' ],
	[ Infinity, 'size: XL' ],
];

/**
 * @param {string} title Title of a pull request, such as `fix: …`.
 * @param {{ filename: string, additions: number, deletions: number }[]} files
 * @return {string[]} The labels, each once. Exactly one is a size.
 */
export function pullRequestLabels( title, files ) {
	const prefix = /^([a-z]+)(?:\([^)]*\))?!?:/i.exec( title )?.[ 1 ];
	const lines = files
		.filter( ( { filename } ) => filename !== 'package-lock.json' )
		.reduce( ( sum, file ) => sum + file.additions + file.deletions, 0 );
	const labels = [
		TITLES.get( prefix?.toLowerCase() ),
		...files.map(
			( { filename } ) =>
				FOLDERS.find( ( [ pattern ] ) => pattern.test( filename ) )?.[ 1 ]
		),
		SIZES.find( ( [ end ] ) => lines < end )?.[ 1 ],
	];
	return [ ...new Set( labels ) ].filter( ( label ) => label !== undefined );
}

/**
 * @param {string[]} current The labels it has.
 * @param {string[]} wanted  The answer of `pullRequestLabels()`.
 * @return {{ add: string[], remove: string[] }} Only another size is removed:
 *   any other label may come from a person.
 */
export function labelChanges( current, wanted ) {
	return {
		add: wanted.filter( ( label ) => ! current.includes( label ) ),
		remove: current.filter(
			( label ) => label.startsWith( 'size: ' ) && ! wanted.includes( label )
		),
	};
}

/**
 * The issues that an issue waits for, from a line at the top of its text such
 * as `> **Waits for #36 and #37.** It can start when both are merged.`
 *
 * @param {string | null} body
 * @return {number[]}
 */
export function waitsFor( body ) {
	const [ line = '' ] = ( body ?? '' ).trimStart().split( '\n' );
	const [ , list = '' ] = /^> \*\*Waits for ([^.*]+)\.\*\*/.exec( line ) ?? [];
	return [ ...list.matchAll( /#(\d+)/g ) ].map( ( match ) =>
		Number( match[ 1 ] )
	);
}
