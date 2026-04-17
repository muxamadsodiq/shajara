import {
  db,
  getSelfNodeForUser,
  listArchiveEntriesForNodeIds
} from './db.js';

const VALID_RELATIONS = new Set(['father', 'mother', 'son', 'daughter']);

export function assertRelationType(relationType) {
  if (!VALID_RELATIONS.has(relationType)) {
    const error = new Error('Aloqa turi noto‘g‘ri.');
    error.status = 400;
    throw error;
  }
}

export function getNodeById(nodeId) {
  return db.prepare('SELECT * FROM family_nodes WHERE id = ?').get(nodeId);
}

export function getAllConfirmedConnections() {
  return db
    .prepare('SELECT * FROM connections WHERE confirmed = 1 ORDER BY id')
    .all();
}

export function getConnectedNodeIds(startNodeId) {
  const connections = getAllConfirmedConnections();
  const adjacency = new Map();

  for (const connection of connections) {
    if (!adjacency.has(connection.parent_node_id)) {
      adjacency.set(connection.parent_node_id, []);
    }

    if (!adjacency.has(connection.child_node_id)) {
      adjacency.set(connection.child_node_id, []);
    }

    adjacency.get(connection.parent_node_id).push(connection.child_node_id);
    adjacency.get(connection.child_node_id).push(connection.parent_node_id);
  }

  const visited = new Set([startNodeId]);
  const queue = [startNodeId];

  while (queue.length) {
    const current = queue.shift();
    const neighbours = adjacency.get(current) || [];

    for (const next of neighbours) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  return [...visited];
}

export function getVisibleNodeIdsForUser(userId) {
  const selfNode = getSelfNodeForUser(userId);

  if (!selfNode) {
    return [];
  }

  return getConnectedNodeIds(selfNode.id);
}

export function isNodeVisibleToUser(userId, nodeId) {
  return getVisibleNodeIdsForUser(userId).includes(Number(nodeId));
}

export function canManageNode(userId, node) {
  if (!node) {
    return false;
  }

  return (
    node.linked_user_id === userId ||
    (!node.linked_user_id && node.created_by_user_id === userId)
  );
}

export function buildFamilyGraphForUser(user) {
  const visibleIds = getVisibleNodeIdsForUser(user.id);
  const visibleSet = new Set(visibleIds);
  const selfNode = getSelfNodeForUser(user.id);
  const users = db.prepare('SELECT * FROM users').all();
  const usersById = new Map(users.map((entry) => [entry.id, entry]));
  const nodes = db
    .prepare('SELECT * FROM family_nodes ORDER BY id')
    .all()
    .filter((node) => visibleSet.has(node.id))
    .map((node) => {
      const linkedUser = node.linked_user_id
        ? usersById.get(node.linked_user_id)
        : null;

      return {
        ...node,
        unique_family_id: linkedUser?.unique_family_id || null,
        is_current_user_node: selfNode?.id === node.id,
        is_managed_by_current_user: canManageNode(user.id, node)
      };
    });

  const connections = getAllConfirmedConnections().filter(
    (connection) =>
      visibleSet.has(connection.parent_node_id) &&
      visibleSet.has(connection.child_node_id)
  );

  const pendingInvitations = db
    .prepare(
      `
        SELECT
          invitations.*,
          users.first_name AS from_first_name,
          users.last_name AS from_last_name,
          family_nodes.first_name AS anchor_first_name,
          family_nodes.last_name AS anchor_last_name
        FROM invitations
        JOIN users ON users.id = invitations.from_user_id
        JOIN family_nodes ON family_nodes.id = invitations.node_id
        WHERE invitations.status = 'pending'
        ORDER BY invitations.created_at DESC
      `
    )
    .all();

  const outgoingInvitations = pendingInvitations.filter(
    (invitation) => invitation.from_user_id === user.id
  );

  const incomingInvitations = pendingInvitations.filter(
    (invitation) => invitation.to_unique_id === user.unique_family_id
  );

  const pendingCountByNodeId = new Map();

  for (const invitation of pendingInvitations) {
    if (visibleSet.has(invitation.node_id)) {
      pendingCountByNodeId.set(
        invitation.node_id,
        (pendingCountByNodeId.get(invitation.node_id) || 0) + 1
      );
    }
  }

  for (const node of nodes) {
    node.pending_invitation_count = pendingCountByNodeId.get(node.id) || 0;
  }

  const archiveEntries = listArchiveEntriesForNodeIds(visibleIds, 120);

  return {
    currentUserNodeId: selfNode?.id || null,
    nodes,
    connections,
    incomingInvitations,
    outgoingInvitations: outgoingInvitations.filter((invitation) =>
      visibleSet.has(invitation.node_id)
    ),
    archiveEntries,
    stats: {
      memberCount: nodes.length,
      connectionCount: connections.length
    }
  };
}

export function getNodeDetailForUser(user, nodeId) {
  const numericNodeId = Number(nodeId);

  if (!isNodeVisibleToUser(user.id, numericNodeId)) {
    const error = new Error('Bu tugunni ko‘rish huquqi yo‘q.');
    error.status = 403;
    throw error;
  }

  const node = getNodeById(numericNodeId);
  const linkedUser = node.linked_user_id
    ? db
        .prepare(
          'SELECT unique_family_id, first_name, last_name FROM users WHERE id = ?'
        )
        .get(node.linked_user_id)
    : null;

  const comments = db
    .prepare(
      `
        SELECT
          comments.*,
          users.first_name AS author_first_name,
          users.last_name AS author_last_name
        FROM comments
        JOIN users ON users.id = comments.author_user_id
        WHERE comments.node_id = ?
        ORDER BY comments.created_at DESC
      `
    )
    .all(numericNodeId)
    .map((comment) => ({
      ...comment,
      can_edit: comment.author_user_id === user.id
    }));

  const pendingInvitations = db
    .prepare(
      `
        SELECT
          invitations.*,
          users.first_name AS from_first_name,
          users.last_name AS from_last_name
        FROM invitations
        JOIN users ON users.id = invitations.from_user_id
        WHERE invitations.node_id = ? AND invitations.status = 'pending'
        ORDER BY invitations.created_at DESC
      `
    )
    .all(numericNodeId);

  const archiveEntries = listArchiveEntriesForNodeIds([numericNodeId], 30);

  return {
    ...node,
    unique_family_id: linkedUser?.unique_family_id || null,
    linked_profile_name: linkedUser
      ? `${linkedUser.first_name} ${linkedUser.last_name}`
      : null,
    is_managed_by_current_user: canManageNode(user.id, node),
    comments,
    pendingInvitations,
    archiveEntries
  };
}

export function createConnectionForRelation(anchorNodeId, relativeNodeId, relationType) {
  if (relationType === 'father' || relationType === 'mother') {
    return {
      parentNodeId: relativeNodeId,
      childNodeId: anchorNodeId
    };
  }

  return {
    parentNodeId: anchorNodeId,
    childNodeId: relativeNodeId
  };
}
