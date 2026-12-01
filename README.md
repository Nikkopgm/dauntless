# dauntless
[![Build Status](https://travis-ci.org/cmeister2/dauntless.svg?branch=master)](https://travis-ci.org/cmeister2/dauntless)

Tools for analysing the forward DNS data set published at https://scans.io/study/sonar.fdns_v2

## Claude Code plugin: OmniRoute

This repository also ships a Claude Code plugin with two skills:

- `omniroute`: install, start, configure and use the [OmniRoute](https://github.com/cheaper-inference/OmniRoute) AI gateway.
- `omniroute-claude-setup`: point Claude Code at an OmniRoute server.

Install it in Claude Code:

```
/plugin marketplace add nikkopgm/dauntless
/plugin install omniroute@dauntless
```

From a local clone: `/plugin marketplace add ./path/to/dauntless`, then the same install line.
