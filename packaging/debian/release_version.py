"""Canonical public Debian version, GitHub tag and transport filename."""
import re

VERSION = re.compile(r'([0-9]+\.[0-9]+\.[0-9]+)(?:~((?:beta|rc)[1-9][0-9]*))?-([1-9][0-9]*)')


def release(version):
    match = VERSION.fullmatch(version)
    if not match or len(version) > 48:
        raise ValueError('Expected X.Y.Z[~betaN|~rcN]-R')
    app, stage, revision = match.groups()
    tag = 'v' + app + ('-' + stage if stage else '')
    if revision != '1':
        tag += '-deb' + revision
    # Keep the actual Debian version in control. Use a URL-safe asset name.
    return app, 'test' if stage else 'stable', tag, 'rpffree_' + version.replace('~', '-') + '_all.deb'


def from_asset(filename):
    match = re.fullmatch(r'rpffree_([0-9.]+)(?:-((?:beta|rc)[0-9]+))?-([0-9]+)_all\.deb', filename)
    if not match:
        raise ValueError('Unexpected asset')
    app, stage, revision = match.groups()
    version = app + ('~' + stage if stage else '') + '-' + revision
    if release(version)[3] != filename:
        raise ValueError('Non-canonical filename')
    return version
