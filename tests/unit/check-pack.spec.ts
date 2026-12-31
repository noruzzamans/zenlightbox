// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { checkPack } from '../../scripts/check-pack.mjs';

const MANIFEST = {
	main: './dist/index.js',
	module: './dist/index.js',
	types: './dist/index.d.ts',
	style: './dist/all.css',
	unpkg: './dist/all.min.js',
	jsdelivr: './dist/all.min.js',
	exports: {
		'.': { types: './dist/index.d.ts', default: './dist/index.js' },
		'./styles/*.css': './dist/styles/*.css',
		'./package.json': './package.json',
	},
	scripts: { build: 'node build.mjs', prepack: 'npm run build' },
	dependencies: {},
	peerDependencies: { swiper: '>=14' },
	peerDependenciesMeta: { swiper: { optional: true } },
};
const PATHS = [
	'CHANGELOG.md',
	'LICENSE',
	'README.md',
	'dist/all.css',
	'dist/all.min.js',
	'dist/index.d.ts',
	'dist/index.js',
	'dist/styles/core.css',
	'package.json',
];
const BUDGET = { size: 1000, unpackedSize: 5000 };

const pack = ( paths = PATHS, sizes = BUDGET ) => ( {
	files: paths.map( ( path ) => ( { path, size: 1 } ) ),
	...sizes,
} );
const without = ( path: string ) => PATHS.filter( ( file ) => file !== path );
const withMap = ( path: string, source: string ) => ( {
	...pack(),
	files: [ ...pack().files, { path, size: 1, sources: [ source ] } ],
} );

describe( 'the check of the package', () => {
	it( 'passes a good package that is as large as its limits', () => {
		expect( checkPack( MANIFEST, pack(), BUDGET ) ).toEqual( [] );
	} );

	it.each( [
		'src/index.ts',
		'.env',
		'dist/.env',
		'dist/core/url.spec.js',
		'dist/index.ts',
		'docs/dist/index.js',
	] )( 'fails with the file %s', ( path ) => {
		expect(
			checkPack( MANIFEST, pack( [ ...PATHS, path ] ), BUDGET )
		).toEqual( [ `${ path } does not belong in the package.` ] );
	} );

	it.each( [
		[ 'dist/all.css', 'style' ],
		[ 'dist/index.d.ts', 'types' ],
		[ 'dist/index.d.ts', 'exports["."]["types"]' ],
		[ 'package.json', 'exports["./package.json"]' ],
	] )( 'fails when %s is missing for %s', ( path, place ) => {
		expect(
			checkPack( MANIFEST, pack( without( path ) ), BUDGET )
		).toContain( `${ path } is not in the package, but ${ place } names it.` );
	} );

	it( 'fails when an entry with * matches no file', () => {
		expect(
			checkPack(
				MANIFEST,
				pack( without( 'dist/styles/core.css' ) ),
				BUDGET
			)
		).toEqual( [
			'dist/styles/*.css is not in the package, but exports["./styles/*.css"] names it.',
		] );
	} );

	it( 'fails when an entry field is gone', () => {
		expect(
			checkPack( { ...MANIFEST, main: undefined }, pack(), BUDGET )
		).toEqual( [ 'package.json has no path in main.' ] );
	} );

	it.each( [
		[ 'dist/index.js.map', '../src/index.ts' ],
		[ 'dist/chunks/a.js.map', '../../src/core/url.ts' ],
	] )( 'passes %s with the source %s', ( path, source ) => {
		expect(
			checkPack( MANIFEST, withMap( path, source ), BUDGET )
		).toEqual( [] );
	} );

	it.each( [
		'/home/somebody/src/index.ts',
		'C:\\Users\\somebody\\src\\index.ts',
		'file:///home/somebody/src/index.ts',
		'../node_modules/swiper/swiper.mjs',
		'../src/node_modules/a.js',
		'../../src/index.ts',
		'index.ts',
	] )( 'fails with the source %s in a map', ( source ) => {
		expect(
			checkPack(
				MANIFEST,
				withMap( 'dist/index.js.map', source ),
				BUDGET
			)
		).toEqual( [
			`dist/index.js.map names the source ${ source }, which is not a relative path into src/.`,
		] );
	} );

	it.each( [ 'preinstall', 'install', 'postinstall', 'prepare' ] )(
		'fails with the script %s',
		( name ) => {
			const scripts = { ...MANIFEST.scripts, [ name ]: 'node a.mjs' };
			const messages = checkPack(
				{ ...MANIFEST, scripts },
				pack(),
				BUDGET
			);
			expect( messages ).toHaveLength( 1 );
			expect( messages[ 0 ] ).toContain( `The script ${ name } ` );
		}
	);

	it.each( [
		[ 'dependencies', { dependencies: { a: '1.0.0' } } ],
		[ 'optionalDependencies', { optionalDependencies: { a: '1.0.0' } } ],
		[ 'bundleDependencies', { bundleDependencies: [ 'a' ] } ],
		[ 'bundleDependencies', { bundleDependencies: true } ],
		[ 'bin', { bin: './dist/index.js' } ],
		[ 'a', { peerDependencies: { swiper: '>=14', a: '1.0.0' } } ],
		[ 'swiper', { peerDependenciesMeta: {} } ],
	] )( 'names %s with the manifest %j', ( name, change ) => {
		const messages = checkPack(
			{ ...MANIFEST, ...change },
			pack(),
			BUDGET
		);
		expect( messages ).toHaveLength( 1 );
		expect( messages[ 0 ] ).toMatch( new RegExp( `^${ name } ` ) );
	} );

	it.each( [ 'size', 'unpackedSize' ] as const )(
		'fails when %s is one byte over',
		( field ) => {
			const limit = BUDGET[ field ].toLocaleString( 'en-US' );
			const [ message, ...rest ] = checkPack(
				MANIFEST,
				pack( PATHS, { ...BUDGET, [ field ]: BUDGET[ field ] + 1 } ),
				BUDGET
			);
			expect( message ).toMatch( new RegExp( `^The ${ field } is ` ) );
			expect( message ).toContain( `1 over the limit of ${ limit }.` );
			expect( rest ).toEqual( [] );
		}
	);

	it.each( [ undefined, {}, { size: '1', unpackedSize: 0 } ] )(
		'fails with the limits %j',
		( budget ) => {
			const messages = checkPack( MANIFEST, pack(), budget );
			expect( messages ).toHaveLength( 2 );
			expect( messages[ 0 ] ).toContain( 'needs the field size ' );
			expect( messages[ 1 ] ).toContain( 'needs the field unpackedSize ' );
		}
	);
} );
