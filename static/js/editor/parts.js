// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors
// The editor's optional parts. Each registers itself with extensions.js when imported.

import "./csvpart.js?v=dfd156f111";
import "./qdmrpart.js?v=f1e0c56d49";
import "./contactspart.js?v=c79dd58db3";
import { register } from "./extensions.js?v=c16ffd9bbf";
import { protectedPart } from "./protectedpart.js";

register(protectedPart);
