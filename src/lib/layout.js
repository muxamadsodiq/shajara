import { MarkerType } from '@xyflow/react';

const NODE_WIDTH = 250;
const LEVEL_GAP = 230;
const COUPLE_GAP = 42;
const ROOT_GAP = 90;
const CHILD_UNIT_GAP = 56;

function getInitials(firstName, lastName) {
  return `${firstName?.[0] || ''}${lastName?.[0] || ''}`.toUpperCase();
}

function sortNodes(nodes) {
  return nodes.slice().sort((left, right) =>
    `${left.last_name} ${left.first_name}`.localeCompare(
      `${right.last_name} ${right.first_name}`
    )
  );
}

function getEdgeColor(relationType) {
  if (relationType === 'mother') {
    return '#10b981';
  }

  if (relationType === 'father') {
    return '#0891b2';
  }

  return '#14b8a6';
}

function buildFamilyMaps(graph) {
  const nodesById = new Map(graph.nodes.map((node) => [node.id, node]));
  const parentsByChild = new Map();
  const childrenByParent = new Map();
  const relationByPair = new Map();

  for (const node of graph.nodes) {
    parentsByChild.set(node.id, []);
    childrenByParent.set(node.id, []);
  }

  for (const connection of graph.connections) {
    const parentId = connection.parent_node_id;
    const childId = connection.child_node_id;

    parentsByChild.get(childId)?.push(parentId);
    childrenByParent.get(parentId)?.push(childId);
    relationByPair.set(`${parentId}-${childId}`, connection.relation_type);
  }

  return {
    nodesById,
    parentsByChild,
    childrenByParent,
    relationByPair
  };
}

function buildPairMetadata(graph, maps) {
  const sharedChildrenByPair = new Map();

  for (const node of graph.nodes) {
    const parentIds = [...new Set(maps.parentsByChild.get(node.id) || [])];

    if (parentIds.length < 2) {
      continue;
    }

    const [firstParentId, secondParentId] = parentIds.sort((left, right) => left - right);
    const pairKey = `${firstParentId}-${secondParentId}`;

    if (!sharedChildrenByPair.has(pairKey)) {
      sharedChildrenByPair.set(pairKey, new Set());
    }

    sharedChildrenByPair.get(pairKey).add(node.id);
  }

  const candidates = [...sharedChildrenByPair.entries()]
    .map(([pairKey, childSet]) => {
      const [leftId, rightId] = pairKey.split('-').map(Number);

      return {
        pairKey,
        leftId,
        rightId,
        childIds: [...childSet],
        sharedCount: childSet.size
      };
    })
    .sort((left, right) => right.sharedCount - left.sharedCount);

  const chosenPairs = [];
  const pairedNodeIds = new Set();

  for (const candidate of candidates) {
    if (pairedNodeIds.has(candidate.leftId) || pairedNodeIds.has(candidate.rightId)) {
      continue;
    }

    pairedNodeIds.add(candidate.leftId);
    pairedNodeIds.add(candidate.rightId);
    chosenPairs.push(candidate);
  }

  return {
    chosenPairs,
    pairedNodeIds
  };
}

function orderPairNodeIds(pair, maps) {
  const sharedChildId = pair.childIds[0];
  const leftRole = maps.relationByPair.get(`${pair.leftId}-${sharedChildId}`);
  const rightRole = maps.relationByPair.get(`${pair.rightId}-${sharedChildId}`);

  if (leftRole === 'father' && rightRole === 'mother') {
    return [pair.leftId, pair.rightId];
  }

  if (leftRole === 'mother' && rightRole === 'father') {
    return [pair.rightId, pair.leftId];
  }

  const leftNode = maps.nodesById.get(pair.leftId);
  const rightNode = maps.nodesById.get(pair.rightId);

  return sortNodes([leftNode, rightNode]).map((node) => node.id);
}

function buildDisplayUnits(graph, maps) {
  const { chosenPairs } = buildPairMetadata(graph, maps);
  const unitByNodeId = new Map();
  const units = [];
  const pairChildAssignments = new Set();

  for (const pair of chosenPairs) {
    const allChildren = new Set([
      ...(maps.childrenByParent.get(pair.leftId) || []),
      ...(maps.childrenByParent.get(pair.rightId) || [])
    ]);
    const orderedNodeIds = orderPairNodeIds(pair, maps);
    const orderedChildIds = sortNodes(
      [...allChildren].map((childId) => maps.nodesById.get(childId))
    ).map((child) => child.id);

    orderedChildIds.forEach((childId) => pairChildAssignments.add(childId));

    const unit = {
      id: `unit-pair-${orderedNodeIds[0]}-${orderedNodeIds[1]}`,
      type: 'pair',
      nodeIds: orderedNodeIds,
      childIds: orderedChildIds,
      width: 0
    };

    units.push(unit);
    unitByNodeId.set(orderedNodeIds[0], unit);
    unitByNodeId.set(orderedNodeIds[1], unit);
  }

  for (const node of sortNodes(graph.nodes)) {
    if (unitByNodeId.has(node.id)) {
      continue;
    }

    const ownChildren = (maps.childrenByParent.get(node.id) || []).filter(
      (childId) => !pairChildAssignments.has(childId)
    );

    const unit = {
      id: `unit-single-${node.id}`,
      type: ownChildren.length ? 'single-parent' : 'single',
      nodeIds: [node.id],
      childIds: sortNodes(ownChildren.map((childId) => maps.nodesById.get(childId))).map(
        (child) => child.id
      ),
      width: 0
    };

    units.push(unit);
    unitByNodeId.set(node.id, unit);
  }

  return {
    units,
    unitByNodeId
  };
}

function getOwnUnitWidth(unit) {
  if (unit.nodeIds.length === 2) {
    return NODE_WIDTH * 2 + COUPLE_GAP;
  }

  return NODE_WIDTH;
}

function dedupeUnits(units) {
  const seen = new Set();
  const result = [];

  for (const unit of units) {
    if (!unit || seen.has(unit.id)) {
      continue;
    }

    seen.add(unit.id);
    result.push(unit);
  }

  return result;
}

function measureUnit(unit, unitByNodeId, measured = new Map(), path = new Set()) {
  if (measured.has(unit.id)) {
    return measured.get(unit.id);
  }

  if (path.has(unit.id)) {
    const ownWidth = getOwnUnitWidth(unit);
    measured.set(unit.id, ownWidth);
    return ownWidth;
  }

  path.add(unit.id);

  const childUnits = dedupeUnits(unit.childIds.map((childId) => unitByNodeId.get(childId)));
  const childWidths = childUnits.map((childUnit) =>
    measureUnit(childUnit, unitByNodeId, measured, path)
  );
  const childrenTotalWidth = childWidths.length
    ? childWidths.reduce((sum, width) => sum + width, 0) +
      CHILD_UNIT_GAP * (childWidths.length - 1)
    : 0;
  const width = Math.max(getOwnUnitWidth(unit), childrenTotalWidth);

  path.delete(unit.id);
  measured.set(unit.id, width);
  unit.width = width;
  return width;
}

function placeUnit({
  unit,
  centerX,
  level,
  unitByNodeId,
  nodePositions,
  visited,
  maps
}) {
  if (visited.has(unit.id)) {
    return;
  }

  visited.add(unit.id);
  const y = level * LEVEL_GAP;
  const ownWidth = getOwnUnitWidth(unit);
  const ownStartX = centerX - ownWidth / 2;

  if (unit.nodeIds.length === 2) {
    nodePositions.set(unit.nodeIds[0], {
      x: ownStartX,
      y
    });
    nodePositions.set(unit.nodeIds[1], {
      x: ownStartX + NODE_WIDTH + COUPLE_GAP,
      y
    });
  } else {
    nodePositions.set(unit.nodeIds[0], {
      x: centerX - NODE_WIDTH / 2,
      y
    });
  }

  const childUnits = dedupeUnits(
    unit.childIds
      .map((childId) => unitByNodeId.get(childId))
      .sort((left, right) => {
        const leftNode = maps.nodesById.get(left.nodeIds[0]);
        const rightNode = maps.nodesById.get(right.nodeIds[0]);
        return `${leftNode.last_name} ${leftNode.first_name}`.localeCompare(
          `${rightNode.last_name} ${rightNode.first_name}`
        );
      })
  );

  if (!childUnits.length) {
    return;
  }

  const childrenTotalWidth =
    childUnits.reduce((sum, childUnit) => sum + childUnit.width, 0) +
    CHILD_UNIT_GAP * (childUnits.length - 1);

  let cursor = centerX - childrenTotalWidth / 2;

  for (const childUnit of childUnits) {
    const childCenter = cursor + childUnit.width / 2;

    placeUnit({
      unit: childUnit,
      centerX: childCenter,
      level: level + 1,
      unitByNodeId,
      nodePositions,
      visited,
      maps
    });

    cursor += childUnit.width + CHILD_UNIT_GAP;
  }
}

function buildRootUnits(graph, maps, unitByNodeId) {
  const parentCounts = new Map(graph.nodes.map((node) => [node.id, 0]));

  for (const connection of graph.connections) {
    parentCounts.set(
      connection.child_node_id,
      (parentCounts.get(connection.child_node_id) || 0) + 1
    );
  }

  const roots = graph.nodes.filter((node) => (parentCounts.get(node.id) || 0) === 0);
  const rootUnits = dedupeUnits(
    sortNodes(roots).map((rootNode) => unitByNodeId.get(rootNode.id))
  );

  if (rootUnits.length) {
    return rootUnits;
  }

  return dedupeUnits(sortNodes(graph.nodes).map((node) => unitByNodeId.get(node.id)));
}

function buildCoupleEdges(units) {
  return units
    .filter((unit) => unit.type === 'pair' && unit.nodeIds.length === 2)
    .map((unit) => ({
      id: `couple-${unit.nodeIds[0]}-${unit.nodeIds[1]}`,
      source: String(unit.nodeIds[0]),
      target: String(unit.nodeIds[1]),
      type: 'straight',
      animated: false,
      style: {
        strokeWidth: 2,
        stroke: '#94a3b8',
        strokeDasharray: '7 6'
      }
    }));
}

export function buildFlowGraph(graph, onSelectNode) {
  if (!graph) {
    return { nodes: [], edges: [] };
  }

  const maps = buildFamilyMaps(graph);
  const { units, unitByNodeId } = buildDisplayUnits(graph, maps);

  for (const unit of units) {
    measureUnit(unit, unitByNodeId);
  }

  const rootUnits = buildRootUnits(graph, maps, unitByNodeId);
  const nodePositions = new Map();
  const visitedUnits = new Set();
  const totalRootWidth =
    rootUnits.reduce((sum, unit) => sum + unit.width, 0) +
    ROOT_GAP * Math.max(rootUnits.length - 1, 0);

  let cursor = -totalRootWidth / 2;

  for (const rootUnit of rootUnits) {
    const centerX = cursor + rootUnit.width / 2;

    placeUnit({
      unit: rootUnit,
      centerX,
      level: 0,
      unitByNodeId,
      nodePositions,
      visited: visitedUnits,
      maps
    });

    cursor += rootUnit.width + ROOT_GAP;
  }

  const flowNodes = sortNodes(graph.nodes).map((node) => {
    const position = nodePositions.get(node.id) || { x: 0, y: 0 };

    return {
      id: String(node.id),
      type: 'familyMember',
      position,
      data: {
        ...node,
        initials: getInitials(node.first_name, node.last_name),
        onSelectNode
      }
    };
  });

  const relationEdges = graph.connections.map((connection) => ({
    id: `connection-${connection.id}`,
    source: String(connection.parent_node_id),
    target: String(connection.child_node_id),
    type: 'smoothstep',
    animated: false,
    style: {
      strokeWidth: 2.5,
      stroke: getEdgeColor(connection.relation_type)
    },
    markerEnd: {
      type: MarkerType.ArrowClosed,
      color: getEdgeColor(connection.relation_type)
    }
  }));

  return {
    nodes: flowNodes,
    edges: [...buildCoupleEdges(units), ...relationEdges]
  };
}
