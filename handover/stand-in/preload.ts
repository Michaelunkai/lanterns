import { plugin } from 'bun'
plugin({ name: 'kit', setup(b) { b.module('claude-code/testing', () => ({ exports: require(import.meta.dir + '/testing.ts'), loader: 'object' })) } })
