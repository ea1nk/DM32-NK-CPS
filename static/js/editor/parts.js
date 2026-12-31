// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// The editor's optional parts. Each registers itself with extensions.js when imported.

import "./csvpart.js?v=fb3ceba7b4";
import "./qdmrpart.js?v=5239e8a7c0";
import "./contactspart.js?v=5167967183";
import { register } from "./extensions.js?v=c16ffd9bbf";
import { protectedPart } from "./protectedpart.js";

register(protectedPart);
