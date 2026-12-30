// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// The editor's optional parts. Each registers itself with extensions.js when imported.

import "./csvpart.js?v=cdc9a9178f";
import "./qdmrpart.js?v=db4b294338";
import "./contactspart.js?v=8169c46a2b";
import { register } from "./extensions.js?v=c16ffd9bbf";
import { protectedPart } from "./protectedpart.js";

register(protectedPart);
