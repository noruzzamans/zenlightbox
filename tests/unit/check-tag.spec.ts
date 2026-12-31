// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { checkTag } from '../../scripts/check-tag.mjs';

const changelog = ( ...headings: string[] ) =>
	[ '# Changelog', ...headings, 'Text of the entry.' ].join( '\n\n' );
const DATED = changelog( '## [0.1.0] - 2027-01-31' );

describe( 'the check of the version tag', () => {
	it( 'passes the tag of a version with a dated entry', () => {
		expect( checkTag( 'v0.1.0', '0.1.0', DATED ) ).toEqual( [] );
	} );

	it.each( [ 'v0.1.1', '0.1.0', 'v0.1.0-beta.1', 'v0.1.0 ', '' ] )(
		'fails with the tag "%s"',
		( tag ) => {
			expect( checkTag( tag, '0.1.0', DATED ) ).toEqual( [
				`The tag "${ tag }" has to be "v0.1.0", as the version in package.json.`,
			] );
		}
	);

	it.each( [ '0.1', '0.1.0-beta.1', '' ] )(
		'fails with the version "%s"',
		( version ) => {
			expect(
				checkTag(
					`v${ version }`,
					version,
					changelog( `## [${ version }] - 2027-01-31` )
				)
			).toEqual( [
				`The version "${ version }" in package.json has to have the form X.Y.Z.`,
			] );
		}
	);

	it( 'fails without an entry in the changelog', () => {
		expect(
			checkTag(
				'v0.1.0',
				'0.1.0',
				changelog( '## [0.1.1] - 2027-01-31', '## [10.1.0] - 2027-01-31' )
			)
		).toEqual( [ 'CHANGELOG.md has no entry for 0.1.0.' ] );
	} );

	it.each( [ ' - Unreleased', '', ' - 31.01.2027', ' - 2027-01-31 (draft)' ] )(
		'fails with an entry that ends in "%s"',
		( end ) => {
			const messages = checkTag(
				'v0.1.0',
				'0.1.0',
				changelog( `## [0.1.0]${ end }`, '## [0.0.9] - 2027-01-31' )
			);
			expect( messages ).toHaveLength( 1 );
			expect( messages[ 0 ] ).toContain( 'needs a date' );
		}
	);

	it( 'names every broken rule at once', () => {
		expect(
			checkTag( 'v2', '1', changelog( '## [1] - Unreleased' ) )
		).toHaveLength( 3 );
	} );
} );
