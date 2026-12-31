/**
 * Asks npm what the package would contain and fails when a file is unknown or
 * missing, when a source map leads out of src/, when the manifest could run or
 * install something, or when the package is too large. The limits are in the
 * field `packBudget` of package.json. It writes and publishes nothing.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath( new URL( '..', import.meta.url ) );

const DOCUMENTS = [ 'package.json', 'README.md', 'CHANGELOG.md', 'LICENSE' ];
const BUILT = /^dist\/.+\.(?:js|d\.ts|js\.map|css)$/;
const TEST = /\.(?:spec|test)\./;
const ENTRY_FIELDS = [ 'main', 'module', 'types', 'style', 'unpkg', 'jsdelivr' ];
// npm runs these on the computer of whoever installs the package.
const INSTALL_SCRIPTS = [ 'preinstall', 'install', 'postinstall', 'prepare' ];
const DEPENDENCY_FIELDS = [
	'dependencies',
	'optionalDependencies',
	'bundleDependencies',
	'bundledDependencies',
];
const LIMITS = /** @type {const} */ ( [ 'size', 'unpackedSize' ] );

/**
 * @typedef {{ path: string, size: number, sources?: string[] }} PackedFile
 *   `sources` belongs to a source map.
 * @typedef {{ files: PackedFile[], size: number, unpackedSize: number }} Pack
 */

/** @param {number} bytes */
const format = ( bytes ) => bytes.toLocaleString( 'en-US' );

/**
 * The names in a field that is an object or a list.
 *
 * @param {unknown} value
 * @return {string[]}
 */
function names( value ) {
	if ( Array.isArray( value ) ) {
		return value.map( String );
	}
	return value && typeof value === 'object' ? Object.keys( value ) : [];
}

/**
 * Every path in a field, with the name of the place that holds it.
 *
 * @param {unknown} value
 * @param {string}  field
 * @return {[ field: string, path: string ][]}
 */
function entries( value, field ) {
	if ( typeof value === 'string' ) {
		return [ [ field, posix.normalize( value ) ] ];
	}
	return value && typeof value === 'object'
		? Object.entries( value ).flatMap( ( [ key, inner ] ) =>
				entries( inner, `${ field }["${ key }"]` )
			)
		: [];
}

/**
 * @param {string}   path  May have a `*`, as in `exports`.
 * @param {string[]} files
 */
function isPacked( path, files ) {
	const [ start = '', ...rest ] = path.split( '*' );
	if ( ! rest.length ) {
		return files.includes( path );
	}
	const end = rest.join( '*' );
	return files.some(
		( file ) =>
			file.length > start.length + end.length &&
			file.startsWith( start ) &&
			file.endsWith( end )
	);
}

/**
 * @param {string} map    Path of the source map in the package.
 * @param {string} source One of its `sources`.
 */
function isOwnSource( map, source ) {
	return (
		! /^(?:[a-z][a-z\d+.-]*:|[\\/])/i.test( source ) &&
		! source.split( /[\\/]/ ).includes( 'node_modules' ) &&
		posix.join( posix.dirname( map ), source ).startsWith( 'src/' )
	);
}

/**
 * @param {Record<string, unknown>} manifest The content of package.json.
 * @param {Pack}                    pack     What npm would pack.
 * @param {unknown}                 budget   The highest `size` and `unpackedSize`, in bytes.
 * @return {string[]} One message for each broken rule.
 */
export function checkPack( manifest, pack, budget ) {
	/** @type {string[]} */
	const messages = [];
	const files = pack.files.map( ( { path } ) => path );

	for ( const { path, sources = [] } of pack.files ) {
		if (
			! DOCUMENTS.includes( path ) &&
			( ! BUILT.test( path ) || TEST.test( path ) )
		) {
			messages.push( `${ path } does not belong in the package.` );
		}
		for ( const source of sources ) {
			if ( ! isOwnSource( path, source ) ) {
				messages.push(
					`${ path } names the source ${ source }, which is not a relative path into src/.`
				);
			}
		}
	}

	for ( const field of [ ...ENTRY_FIELDS, 'exports' ] ) {
		const paths = entries( manifest[ field ], field );
		if ( ! paths.length ) {
			messages.push( `package.json has no path in ${ field }.` );
		}
		for ( const [ place, path ] of paths ) {
			if ( ! isPacked( path, files ) ) {
				messages.push(
					`${ path } is not in the package, but ${ place } names it.`
				);
			}
		}
	}

	for ( const field of DEPENDENCY_FIELDS ) {
		const found = names( manifest[ field ] );
		if ( found.length || manifest[ field ] === true ) {
			messages.push(
				`${ field } has to be empty${
					found.length ? `, and has ${ found.join( ', ' ) }` : ''
				}.`
			);
		}
	}
	if ( manifest.bin !== undefined ) {
		messages.push( 'bin is not allowed: the package has no command.' );
	}
	const scripts = names( manifest.scripts );
	for ( const name of INSTALL_SCRIPTS ) {
		if ( scripts.includes( name ) ) {
			messages.push(
				`The script ${ name } is not allowed: npm can run it when somebody installs the package.`
			);
		}
	}
	const meta =
		/** @type {Record<string, { optional?: unknown } | undefined>} */ (
			manifest.peerDependenciesMeta ?? {}
		);
	for ( const name of names( manifest.peerDependencies ) ) {
		if ( name !== 'swiper' ) {
			messages.push(
				`${ name } is not allowed in peerDependencies: swiper is the only one.`
			);
		} else if ( meta[ name ]?.optional !== true ) {
			messages.push(
				'swiper has to be marked as optional in peerDependenciesMeta.'
			);
		}
	}

	for ( const field of LIMITS ) {
		const limit = /** @type {Record<string, unknown> | undefined} */ (
			budget
		)?.[ field ];
		if (
			typeof limit !== 'number' ||
			! Number.isSafeInteger( limit ) ||
			limit <= 0
		) {
			messages.push(
				`packBudget in package.json needs the field ${ field } with a whole number above 0.`
			);
		} else if ( pack[ field ] > limit ) {
			messages.push(
				`The ${ field } is ${ format( pack[ field ] ) } bytes, ${ format(
					pack[ field ] - limit
				) } over the limit of ${ format(
					limit
				) }. Make the package smaller, or raise packBudget in package.json and give the reason in the pull request.`
			);
		}
	}
	return messages;
}

/** Runs npm, prints each file with its size and every broken rule. */
function run() {
	const manifest = JSON.parse(
		readFileSync( resolve( ROOT, 'package.json' ), 'utf8' )
	);
	// npm answers with a list that has one entry for each package.
	/** @type {[ Pack ]} */
	const [ pack ] = JSON.parse(
		execFileSync(
			'npm',
			[ 'pack', '--dry-run', '--json', '--ignore-scripts' ],
			{ cwd: ROOT, encoding: 'utf8' }
		)
	);
	for ( const file of pack.files ) {
		if ( file.path.endsWith( '.map' ) ) {
			const { sourceRoot = '', sources } = JSON.parse(
				readFileSync( resolve( ROOT, file.path ), 'utf8' )
			);
			file.sources = sources.map(
				( /** @type {string} */ source ) => sourceRoot + source
			);
		}
	}

	const rows = [
		...pack.files.map( ( { path, size } ) => [ path, format( size ) ] ),
		[ 'Packed', format( pack.size ) ],
		[ 'Unpacked', format( pack.unpackedSize ) ],
	];
	const widths = [ 0, 1 ].map( ( column ) =>
		Math.max( ...rows.map( ( row ) => row[ column ].length ) )
	);
	for ( const [ name, size ] of rows ) {
		console.log(
			`${ name.padEnd( widths[ 0 ] ) }  ${ size.padStart( widths[ 1 ] ) }`
		);
	}

	for ( const message of checkPack( manifest, pack, manifest.packBudget ) ) {
		// GitHub shows a line in this form on the pull request.
		console.log( `::error::${ message }` );
		process.exitCode = 1;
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
