/**
 * Fails when a version tag does not fit the package: the tag has to name the
 * `version` of package.json, and CHANGELOG.md needs a dated entry for it.
 *
 * The tag is the first argument.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * @param {string} tag       Such as `v0.1.0`.
 * @param {string} version   The field `version` of package.json.
 * @param {string} changelog The content of CHANGELOG.md.
 * @return {string[]} One message for each broken rule.
 */
export function checkTag( tag, version, changelog ) {
	/** @type {string[]} */
	const messages = [];
	if ( ! /^\d+\.\d+\.\d+$/.test( version ) ) {
		messages.push(
			`The version "${ version }" in package.json has to have the form X.Y.Z.`
		);
	}
	if ( tag !== `v${ version }` ) {
		messages.push(
			`The tag "${ tag }" has to be "v${ version }", as the version in package.json.`
		);
	}
	const start = `## [${ version }]`;
	const heading = changelog
		.split( /\r?\n/ )
		.find( ( line ) => line.startsWith( start ) );
	if ( heading === undefined ) {
		messages.push( `CHANGELOG.md has no entry for ${ version }.` );
	} else if (
		! /^ - \d{4}-\d{2}-\d{2}$/.test( heading.slice( start.length ) )
	) {
		messages.push(
			`The entry "${ heading }" in CHANGELOG.md needs a date, as in "${ start } - 2027-01-31".`
		);
	}
	return messages;
}

/** Reads the two files of the package and prints every broken rule. */
function run() {
	const [ manifest, changelog ] = [ 'package.json', 'CHANGELOG.md' ].map(
		( file ) =>
			readFileSync( new URL( `../${ file }`, import.meta.url ), 'utf8' )
	);
	const tag = process.argv[ 2 ] ?? '';
	const messages = checkTag( tag, JSON.parse( manifest ).version, changelog );
	for ( const message of messages ) {
		// GitHub shows a line in this form on the run.
		console.log( `::error::${ message }` );
		process.exitCode = 1;
	}
	if ( ! messages.length ) {
		console.log( `${ tag } fits package.json and CHANGELOG.md.` );
	}
}

// Both sides without links, or a linked folder would skip the check.
if (
	process.argv[ 1 ] &&
	realpathSync( process.argv[ 1 ] ) ===
		realpathSync( fileURLToPath( import.meta.url ) )
) {
	run();
}
