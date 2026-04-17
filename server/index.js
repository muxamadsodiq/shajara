import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import express from 'express';
import multer from 'multer';
import {
  CLIENT_ORIGIN,
  AVATAR_DIR,
  PORT,
  ROOT_DIR,
  UPLOAD_DIR
} from './config.js';
import { createToken, requireAuth } from './auth.js';
import {
  createArchiveEntry,
  db,
  getNextFamilyId,
  getSelfNodeForUser,
  getUserByEmail,
  getUserById,
  getUserByUniqueFamilyId,
  runInTransaction,
  serializeUser
} from './db.js';
import {
  assertRelationType,
  buildFamilyGraphForUser,
  canManageNode,
  createConnectionForRelation,
  getNodeById,
  getNodeDetailForUser,
  isNodeVisibleToUser
} from './family.js';

const app = express();

app.use(
  cors({
    origin: CLIENT_ORIGIN,
    credentials: false
  })
);
app.use(express.json({ limit: '4mb' }));
app.use('/uploads', express.static(UPLOAD_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, AVATAR_DIR);
  },
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname || '').toLowerCase() || '.png';
    const safeName = `${Date.now()}-${crypto.randomUUID()}${extension}`;
    callback(null, safeName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype.startsWith('image/')) {
      callback(new Error('Faqat rasm fayllari qabul qilinadi.'));
      return;
    }

    callback(null, true);
  }
});

function asyncRoute(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      const status = error.status || 500;
      res.status(status).json({
        error: error.message || 'Kutilmagan xatolik yuz berdi.'
      });
    }
  };
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function sanitizeText(value) {
  return String(value || '').trim();
}

function parseBirthYear(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const numeric = Number(value);

  if (!Number.isInteger(numeric) || numeric < 0 || numeric > 3000) {
    const error = new Error('Tug‘ilgan yil noto‘g‘ri.');
    error.status = 400;
    throw error;
  }

  return numeric;
}

function buildAuthResponse(user) {
  return {
    token: createToken(user),
    user: serializeUser(user),
    currentUserNodeId: getSelfNodeForUser(user.id)?.id || null
  };
}

function buildNodeSnapshot(node) {
  if (!node) {
    return null;
  }

  return {
    id: node.id,
    first_name: node.first_name,
    last_name: node.last_name,
    birth_year: node.birth_year,
    avatar_url: node.avatar_url,
    notes: node.notes,
    linked_user_id: node.linked_user_id
  };
}

function buildUserSnapshot(user) {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    unique_family_id: user.unique_family_id,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    birth_year: user.birth_year,
    avatar_url: user.avatar_url
  };
}

function buildCommentSnapshot(comment) {
  if (!comment) {
    return null;
  }

  return {
    id: comment.id,
    node_id: comment.node_id,
    author_user_id: comment.author_user_id,
    content: comment.content,
    created_at: comment.created_at,
    updated_at: comment.updated_at
  };
}

function statesDiffer(beforeState, afterState) {
  return JSON.stringify(beforeState) !== JSON.stringify(afterState);
}

function pushArchiveEntry({
  nodeId,
  actorUserId,
  entityType = 'node',
  actionType,
  summary,
  beforeState = null,
  afterState = null
}) {
  createArchiveEntry({
    nodeId,
    actorUserId,
    entityType,
    actionType,
    summary,
    beforeState,
    afterState
  });
}

function syncLinkedNodeFromUser(userId) {
  const user = getUserById(userId);

  db.prepare(
    `
      UPDATE family_nodes
      SET
        first_name = ?,
        last_name = ?,
        birth_year = ?,
        avatar_url = ?
      WHERE linked_user_id = ?
    `
  ).run(
    user.first_name,
    user.last_name,
    user.birth_year,
    user.avatar_url,
    userId
  );
}

app.post(
  '/api/auth/register',
  asyncRoute(async (req, res) => {
    const firstName = sanitizeText(req.body.first_name);
    const lastName = sanitizeText(req.body.last_name);
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');

    if (!firstName || !lastName || !email || password.length < 6) {
      return res.status(400).json({
        error:
          'Ism, familiya, email va kamida 6 belgili parol kiritilishi kerak.'
      });
    }

    if (getUserByEmail(email)) {
      return res.status(409).json({ error: 'Bu email allaqachon band.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = runInTransaction(() => {
      const uniqueFamilyId = getNextFamilyId();
      const result = db
        .prepare(
          `
            INSERT INTO users (
              unique_family_id,
              first_name,
              last_name,
              email,
              password_hash
            ) VALUES (?, ?, ?, ?, ?)
          `
        )
        .run(uniqueFamilyId, firstName, lastName, email, passwordHash);

      const userId = Number(result.lastInsertRowid);

      db.prepare(
        `
          INSERT INTO family_nodes (
            created_by_user_id,
            first_name,
            last_name,
            birth_year,
            avatar_url,
            notes,
            linked_user_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `
      ).run(userId, firstName, lastName, null, null, '', userId);

      const selfNode = getSelfNodeForUser(userId);

      pushArchiveEntry({
        nodeId: selfNode.id,
        actorUserId: userId,
        entityType: 'user',
        actionType: 'register',
        summary: `${firstName} ${lastName} uchun yangi profil va boshlang‘ich tugun yaratildi.`,
        afterState: {
          user: buildUserSnapshot(getUserById(userId)),
          node: buildNodeSnapshot(selfNode)
        }
      });

      return getUserById(userId);
    });

    res.status(201).json(buildAuthResponse(user));
  })
);

app.post(
  '/api/auth/login',
  asyncRoute(async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');
    const user = getUserByEmail(email);

    if (!user) {
      return res.status(401).json({ error: 'Email yoki parol noto‘g‘ri.' });
    }

    const matches = await bcrypt.compare(password, user.password_hash);

    if (!matches) {
      return res.status(401).json({ error: 'Email yoki parol noto‘g‘ri.' });
    }

    res.json(buildAuthResponse(user));
  })
);

app.get(
  '/api/auth/me',
  requireAuth,
  asyncRoute(async (req, res) => {
    const user = getUserById(req.user.id);
    res.json({
      user: serializeUser(user),
      currentUserNodeId: getSelfNodeForUser(user.id)?.id || null
    });
  })
);

app.put(
  '/api/profile',
  requireAuth,
  asyncRoute(async (req, res) => {
    const previousUser = getUserById(req.user.id);
    const firstName = sanitizeText(req.body.first_name);
    const lastName = sanitizeText(req.body.last_name);
    const birthYear = parseBirthYear(req.body.birth_year);

    if (!firstName || !lastName) {
      return res.status(400).json({ error: 'Ism va familiya majburiy.' });
    }

    db.prepare(
      `
        UPDATE users
        SET first_name = ?, last_name = ?, birth_year = ?
        WHERE id = ?
      `
    ).run(firstName, lastName, birthYear, req.user.id);

    syncLinkedNodeFromUser(req.user.id);

    const updatedUser = getUserById(req.user.id);
    const updatedNode = getSelfNodeForUser(req.user.id);

    if (
      statesDiffer(
        buildUserSnapshot(previousUser),
        buildUserSnapshot(updatedUser)
      )
    ) {
      pushArchiveEntry({
        nodeId: updatedNode?.id || null,
        actorUserId: req.user.id,
        entityType: 'user',
        actionType: 'profile_updated',
        summary: `${updatedUser.first_name} ${updatedUser.last_name} profil ma’lumotlarini yangiladi.`,
        beforeState: {
          user: buildUserSnapshot(previousUser)
        },
        afterState: {
          user: buildUserSnapshot(updatedUser),
          node: buildNodeSnapshot(updatedNode)
        }
      });
    }

    res.json({
      user: serializeUser(updatedUser)
    });
  })
);

app.post(
  '/api/profile/avatar',
  requireAuth,
  upload.single('avatar'),
  asyncRoute(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: 'Rasm yuklanmadi.' });
    }

    const previousUser = getUserById(req.user.id);
    const previousNode = getSelfNodeForUser(req.user.id);

    const avatarUrl = `/uploads/avatars/${req.file.filename}`;

    db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(
      avatarUrl,
      req.user.id
    );

    syncLinkedNodeFromUser(req.user.id);

    const updatedUser = getUserById(req.user.id);
    const updatedNode = getSelfNodeForUser(req.user.id);

    pushArchiveEntry({
      nodeId: updatedNode?.id || null,
      actorUserId: req.user.id,
      entityType: 'avatar',
      actionType: 'profile_avatar_updated',
      summary: `${updatedUser.first_name} ${updatedUser.last_name} profil rasmini yangiladi.`,
      beforeState: {
        user: buildUserSnapshot(previousUser),
        node: buildNodeSnapshot(previousNode)
      },
      afterState: {
        user: buildUserSnapshot(updatedUser),
        node: buildNodeSnapshot(updatedNode)
      }
    });

    res.json({
      user: serializeUser(updatedUser)
    });
  })
);

app.delete(
  '/api/profile/avatar',
  requireAuth,
  asyncRoute(async (req, res) => {
    const previousUser = getUserById(req.user.id);
    const previousNode = getSelfNodeForUser(req.user.id);

    db.prepare('UPDATE users SET avatar_url = NULL WHERE id = ?').run(req.user.id);
    syncLinkedNodeFromUser(req.user.id);

    const updatedUser = getUserById(req.user.id);
    const updatedNode = getSelfNodeForUser(req.user.id);

    pushArchiveEntry({
      nodeId: updatedNode?.id || null,
      actorUserId: req.user.id,
      entityType: 'avatar',
      actionType: 'profile_avatar_removed',
      summary: `${updatedUser.first_name} ${updatedUser.last_name} profil rasmini olib tashladi.`,
      beforeState: {
        user: buildUserSnapshot(previousUser),
        node: buildNodeSnapshot(previousNode)
      },
      afterState: {
        user: buildUserSnapshot(updatedUser),
        node: buildNodeSnapshot(updatedNode)
      }
    });

    res.json({
      user: serializeUser(updatedUser)
    });
  })
);

app.get(
  '/api/tree',
  requireAuth,
  asyncRoute(async (req, res) => {
    res.json(buildFamilyGraphForUser(req.user));
  })
);

app.get(
  '/api/invitations',
  requireAuth,
  asyncRoute(async (req, res) => {
    const graph = buildFamilyGraphForUser(req.user);

    res.json({
      incomingInvitations: graph.incomingInvitations,
      outgoingInvitations: graph.outgoingInvitations
    });
  })
);

app.post(
  '/api/nodes/manual',
  requireAuth,
  asyncRoute(async (req, res) => {
    const anchorNodeId = Number(req.body.anchor_node_id);
    const relationType = sanitizeText(req.body.relation_type);
    const firstName = sanitizeText(req.body.first_name);
    const lastName = sanitizeText(req.body.last_name);
    const birthYear = parseBirthYear(req.body.birth_year);
    const notes = sanitizeText(req.body.notes);

    assertRelationType(relationType);

    if (!anchorNodeId || !firstName || !lastName) {
      return res.status(400).json({
        error: 'Qaysi tugunga qo‘shilayotgani va ism-familiya kerak.'
      });
    }

    if (!isNodeVisibleToUser(req.user.id, anchorNodeId)) {
      return res.status(403).json({ error: 'Bu tugunga qo‘sha olmaysiz.' });
    }

    let createdNodeId = null;

    runInTransaction(() => {
      const anchorNode = getNodeById(anchorNodeId);
      const nodeResult = db
        .prepare(
          `
            INSERT INTO family_nodes (
              created_by_user_id,
              first_name,
              last_name,
              birth_year,
              avatar_url,
              notes,
              linked_user_id
            ) VALUES (?, ?, ?, ?, ?, ?, NULL)
          `
        )
        .run(req.user.id, firstName, lastName, birthYear, null, notes);

      const relativeNodeId = Number(nodeResult.lastInsertRowid);
      createdNodeId = relativeNodeId;
      const connection = createConnectionForRelation(
        anchorNodeId,
        relativeNodeId,
        relationType
      );

      db.prepare(
        `
          INSERT INTO connections (
            parent_node_id,
            child_node_id,
            relation_type,
            confirmed
          ) VALUES (?, ?, ?, 1)
        `
      ).run(
        connection.parentNodeId,
        connection.childNodeId,
        relationType
      );

      const createdNode = getNodeById(relativeNodeId);

      pushArchiveEntry({
        nodeId: createdNode.id,
        actorUserId: req.user.id,
        entityType: 'node',
        actionType: 'node_created',
        summary: `${anchorNode.first_name} ${anchorNode.last_name} uchun ${createdNode.first_name} ${createdNode.last_name} qo‘shildi.`,
        afterState: {
          relation_type: relationType,
          anchor_node_id: anchorNodeId,
          node: buildNodeSnapshot(createdNode)
        }
      });
    });

    res.status(201).json({
      graph: buildFamilyGraphForUser(req.user),
      created_node_id: createdNodeId
    });
  })
);

app.post(
  '/api/nodes/invite',
  requireAuth,
  asyncRoute(async (req, res) => {
    const anchorNodeId = Number(req.body.anchor_node_id);
    const relationType = sanitizeText(req.body.relation_type);
    const toUniqueId = sanitizeText(req.body.to_unique_id).toLowerCase();

    assertRelationType(relationType);

    if (!anchorNodeId || !toUniqueId) {
      return res
        .status(400)
        .json({ error: 'Tugun va taklif qilinayotgan ID kerak.' });
    }

    if (!isNodeVisibleToUser(req.user.id, anchorNodeId)) {
      return res.status(403).json({ error: 'Bu tugundan taklif yubora olmaysiz.' });
    }

    if (toUniqueId === req.user.unique_family_id) {
      return res.status(400).json({ error: 'O‘zingizga taklif yubora olmaysiz.' });
    }

    const invitedUser = getUserByUniqueFamilyId(toUniqueId);

    if (!invitedUser) {
      return res.status(404).json({
        error: 'Bu ID bilan ro‘yxatdan o‘tgan foydalanuvchi topilmadi.'
      });
    }

    const pendingExists = db
      .prepare(
        `
          SELECT id
          FROM invitations
          WHERE
            from_user_id = ? AND
            to_unique_id = ? AND
            node_id = ? AND
            relation_type = ? AND
            status = 'pending'
        `
      )
      .get(req.user.id, toUniqueId, anchorNodeId, relationType);

    if (pendingExists) {
      return res.status(409).json({ error: 'Bu taklif allaqachon yuborilgan.' });
    }

    const invitedNode = getSelfNodeForUser(invitedUser.id);

    if (invitedNode && isNodeVisibleToUser(req.user.id, invitedNode.id)) {
      return res
        .status(409)
        .json({ error: 'Bu foydalanuvchi allaqachon shu oilaga ulangan.' });
    }

    const invitationResult = db.prepare(
      `
        INSERT INTO invitations (
          from_user_id,
          to_unique_id,
          node_id,
          relation_type,
          status
        ) VALUES (?, ?, ?, ?, 'pending')
      `
    ).run(req.user.id, toUniqueId, anchorNodeId, relationType);

    const anchorNode = getNodeById(anchorNodeId);

    pushArchiveEntry({
      nodeId: anchorNodeId,
      actorUserId: req.user.id,
      entityType: 'invitation',
      actionType: 'invitation_sent',
      summary: `${anchorNode.first_name} ${anchorNode.last_name} uchun ${toUniqueId} ga taklif yuborildi.`,
      afterState: {
        invitation_id: Number(invitationResult.lastInsertRowid),
        relation_type: relationType,
        to_unique_id: toUniqueId
      }
    });

    res.status(201).json({
      graph: buildFamilyGraphForUser(req.user),
      invitation_id: Number(invitationResult.lastInsertRowid),
      anchor_node_id: anchorNodeId
    });
  })
);

app.get(
  '/api/nodes/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    res.json({
      node: getNodeDetailForUser(req.user, req.params.id)
    });
  })
);

app.put(
  '/api/nodes/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const node = getNodeById(Number(req.params.id));

    if (!node || !isNodeVisibleToUser(req.user.id, node.id)) {
      return res.status(404).json({ error: 'Tugun topilmadi.' });
    }

    if (!canManageNode(req.user.id, node)) {
      return res.status(403).json({ error: 'Bu tugunni tahrirlay olmaysiz.' });
    }

    const firstName = sanitizeText(req.body.first_name);
    const lastName = sanitizeText(req.body.last_name);
    const birthYear = parseBirthYear(req.body.birth_year);
    const notes = sanitizeText(req.body.notes);
    const beforeNode = buildNodeSnapshot(node);

    if (!firstName || !lastName) {
      return res.status(400).json({ error: 'Ism va familiya majburiy.' });
    }

    if (node.linked_user_id) {
      db.prepare(
        `
          UPDATE users
          SET first_name = ?, last_name = ?, birth_year = ?
          WHERE id = ?
        `
      ).run(firstName, lastName, birthYear, node.linked_user_id);

      db.prepare(
        `
          UPDATE family_nodes
          SET first_name = ?, last_name = ?, birth_year = ?, notes = ?
          WHERE id = ?
        `
      ).run(firstName, lastName, birthYear, notes, node.id);
    } else {
      db.prepare(
        `
          UPDATE family_nodes
          SET first_name = ?, last_name = ?, birth_year = ?, notes = ?
          WHERE id = ?
        `
      ).run(firstName, lastName, birthYear, notes, node.id);
    }

    const updatedNode = getNodeById(node.id);

    if (statesDiffer(beforeNode, buildNodeSnapshot(updatedNode))) {
      pushArchiveEntry({
        nodeId: node.id,
        actorUserId: req.user.id,
        entityType: 'node',
        actionType: 'node_updated',
        summary: `${updatedNode.first_name} ${updatedNode.last_name} tuguni tahrirlandi.`,
        beforeState: beforeNode,
        afterState: buildNodeSnapshot(updatedNode)
      });
    }

    res.json({
      node: getNodeDetailForUser(req.user, node.id)
    });
  })
);

app.post(
  '/api/nodes/:id/avatar',
  requireAuth,
  upload.single('avatar'),
  asyncRoute(async (req, res) => {
    const node = getNodeById(Number(req.params.id));

    if (!node || !isNodeVisibleToUser(req.user.id, node.id)) {
      return res.status(404).json({ error: 'Tugun topilmadi.' });
    }

    if (!canManageNode(req.user.id, node)) {
      return res.status(403).json({ error: 'Bu tugunga rasm qo‘ya olmaysiz.' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Rasm yuklanmadi.' });
    }

    const beforeNode = buildNodeSnapshot(node);
    const beforeUser =
      node.linked_user_id === req.user.id ? getUserById(req.user.id) : null;

    const avatarUrl = `/uploads/avatars/${req.file.filename}`;

    db.prepare('UPDATE family_nodes SET avatar_url = ? WHERE id = ?').run(
      avatarUrl,
      node.id
    );

    if (node.linked_user_id === req.user.id) {
      db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(
        avatarUrl,
        req.user.id
      );
    }

    const updatedNode = getNodeById(node.id);
    const updatedUser =
      node.linked_user_id === req.user.id ? getUserById(req.user.id) : null;

    pushArchiveEntry({
      nodeId: node.id,
      actorUserId: req.user.id,
      entityType: 'avatar',
      actionType: 'node_avatar_updated',
      summary: `${updatedNode.first_name} ${updatedNode.last_name} uchun rasm yangilandi.`,
      beforeState: {
        node: beforeNode,
        user: buildUserSnapshot(beforeUser)
      },
      afterState: {
        node: buildNodeSnapshot(updatedNode),
        user: buildUserSnapshot(updatedUser)
      }
    });

    res.json({
      node: getNodeDetailForUser(req.user, node.id),
      user:
        node.linked_user_id === req.user.id
          ? serializeUser(getUserById(req.user.id))
          : null
    });
  })
);

app.delete(
  '/api/nodes/:id/avatar',
  requireAuth,
  asyncRoute(async (req, res) => {
    const node = getNodeById(Number(req.params.id));

    if (!node || !isNodeVisibleToUser(req.user.id, node.id)) {
      return res.status(404).json({ error: 'Tugun topilmadi.' });
    }

    if (!canManageNode(req.user.id, node)) {
      return res.status(403).json({ error: 'Bu tugundagi rasmni olib tashlay olmaysiz.' });
    }

    const beforeNode = buildNodeSnapshot(node);
    const beforeUser =
      node.linked_user_id === req.user.id ? getUserById(req.user.id) : null;

    db.prepare('UPDATE family_nodes SET avatar_url = NULL WHERE id = ?').run(node.id);

    if (node.linked_user_id === req.user.id) {
      db.prepare('UPDATE users SET avatar_url = NULL WHERE id = ?').run(req.user.id);
    }

    const updatedNode = getNodeById(node.id);
    const updatedUser =
      node.linked_user_id === req.user.id ? getUserById(req.user.id) : null;

    pushArchiveEntry({
      nodeId: node.id,
      actorUserId: req.user.id,
      entityType: 'avatar',
      actionType: 'node_avatar_removed',
      summary: `${updatedNode.first_name} ${updatedNode.last_name} uchun rasm olib tashlandi.`,
      beforeState: {
        node: beforeNode,
        user: buildUserSnapshot(beforeUser)
      },
      afterState: {
        node: buildNodeSnapshot(updatedNode),
        user: buildUserSnapshot(updatedUser)
      }
    });

    res.json({
      node: getNodeDetailForUser(req.user, node.id),
      user:
        node.linked_user_id === req.user.id
          ? serializeUser(updatedUser)
          : null
    });
  })
);

app.post(
  '/api/nodes/:id/comments',
  requireAuth,
  asyncRoute(async (req, res) => {
    const nodeId = Number(req.params.id);
    const content = sanitizeText(req.body.content);

    if (!content) {
      return res.status(400).json({ error: 'Comment bo‘sh bo‘lishi mumkin emas.' });
    }

    if (!isNodeVisibleToUser(req.user.id, nodeId)) {
      return res.status(403).json({ error: 'Bu tugunga comment yoza olmaysiz.' });
    }

    db.prepare(
      `
        INSERT INTO comments (
          node_id,
          author_user_id,
          content
        ) VALUES (?, ?, ?)
      `
    ).run(nodeId, req.user.id, content);

    const createdComment = db
      .prepare('SELECT * FROM comments WHERE rowid = last_insert_rowid()')
      .get();

    pushArchiveEntry({
      nodeId,
      actorUserId: req.user.id,
      entityType: 'comment',
      actionType: 'comment_created',
      summary: `Yangi comment qo‘shildi.`,
      afterState: buildCommentSnapshot(createdComment)
    });

    res.status(201).json({
      node: getNodeDetailForUser(req.user, nodeId)
    });
  })
);

app.put(
  '/api/comments/:id',
  requireAuth,
  asyncRoute(async (req, res) => {
    const commentId = Number(req.params.id);
    const content = sanitizeText(req.body.content);
    const comment = db.prepare('SELECT * FROM comments WHERE id = ?').get(commentId);
    const beforeComment = buildCommentSnapshot(comment);

    if (!comment) {
      return res.status(404).json({ error: 'Comment topilmadi.' });
    }

    if (comment.author_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Faqat o‘zingiz yozgan commentni tahrirlaysiz.' });
    }

    if (!content) {
      return res.status(400).json({ error: 'Comment bo‘sh bo‘lishi mumkin emas.' });
    }

    db.prepare(
      `
        UPDATE comments
        SET content = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `
    ).run(content, commentId);

    const updatedComment = db
      .prepare('SELECT * FROM comments WHERE id = ?')
      .get(commentId);

    pushArchiveEntry({
      nodeId: comment.node_id,
      actorUserId: req.user.id,
      entityType: 'comment',
      actionType: 'comment_updated',
      summary: `Comment tahrirlandi.`,
      beforeState: beforeComment,
      afterState: buildCommentSnapshot(updatedComment)
    });

    res.json({
      node: getNodeDetailForUser(req.user, comment.node_id)
    });
  })
);

app.post(
  '/api/invitations/:id/accept',
  requireAuth,
  asyncRoute(async (req, res) => {
    const invitationId = Number(req.params.id);
    const invitation = db
      .prepare('SELECT * FROM invitations WHERE id = ?')
      .get(invitationId);

    if (!invitation || invitation.status !== 'pending') {
      return res.status(404).json({ error: 'Taklif topilmadi.' });
    }

    if (invitation.to_unique_id !== req.user.unique_family_id) {
      return res.status(403).json({ error: 'Bu taklif sizga tegishli emas.' });
    }

    const selfNode = getSelfNodeForUser(req.user.id);
    const connection = createConnectionForRelation(
      invitation.node_id,
      selfNode.id,
      invitation.relation_type
    );

    runInTransaction(() => {
      const existing = db
        .prepare(
          `
            SELECT id
            FROM connections
            WHERE
              parent_node_id = ? AND
              child_node_id = ? AND
              relation_type = ?
          `
        )
        .get(
          connection.parentNodeId,
          connection.childNodeId,
          invitation.relation_type
        );

      if (!existing) {
        db.prepare(
          `
            INSERT INTO connections (
              parent_node_id,
              child_node_id,
              relation_type,
              confirmed
            ) VALUES (?, ?, ?, 1)
          `
        ).run(
          connection.parentNodeId,
          connection.childNodeId,
          invitation.relation_type
        );
      }

      db.prepare(
        `
          UPDATE invitations
          SET status = 'accepted', responded_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `
      ).run(invitationId);
    });

    const anchorNode = getNodeById(invitation.node_id);

    pushArchiveEntry({
      nodeId: invitation.node_id,
      actorUserId: req.user.id,
      entityType: 'invitation',
      actionType: 'invitation_accepted',
      summary: `${anchorNode.first_name} ${anchorNode.last_name} bo‘yicha taklif qabul qilindi.`,
      afterState: {
        invitation_id: invitation.id,
        relation_type: invitation.relation_type,
        accepted_user_id: req.user.id
      }
    });

    res.json({
      graph: buildFamilyGraphForUser(req.user)
    });
  })
);

app.post(
  '/api/invitations/:id/reject',
  requireAuth,
  asyncRoute(async (req, res) => {
    const invitationId = Number(req.params.id);
    const invitation = db
      .prepare('SELECT * FROM invitations WHERE id = ?')
      .get(invitationId);

    if (!invitation || invitation.status !== 'pending') {
      return res.status(404).json({ error: 'Taklif topilmadi.' });
    }

    if (invitation.to_unique_id !== req.user.unique_family_id) {
      return res.status(403).json({ error: 'Bu taklif sizga tegishli emas.' });
    }

    db.prepare(
      `
        UPDATE invitations
        SET status = 'rejected', responded_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `
    ).run(invitationId);

    const anchorNode = getNodeById(invitation.node_id);

    pushArchiveEntry({
      nodeId: invitation.node_id,
      actorUserId: req.user.id,
      entityType: 'invitation',
      actionType: 'invitation_rejected',
      summary: `${anchorNode.first_name} ${anchorNode.last_name} bo‘yicha taklif rad etildi.`,
      afterState: {
        invitation_id: invitation.id,
        relation_type: invitation.relation_type,
        rejected_user_id: req.user.id
      }
    });

    res.json({
      graph: buildFamilyGraphForUser(req.user)
    });
  })
);

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error: 'Rasm yuklashda xatolik yuz berdi.'
    });
  }

  return res.status(400).json({
    error: error.message || 'So‘rovni qayta tekshirib ko‘ring.'
  });
});

const distDir = path.join(ROOT_DIR, 'dist');

if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));

  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

export function startServer(port = PORT) {
  return app.listen(port, () => {
    console.log(`Shajara server is running on http://localhost:${port}`);
  });
}

const currentFilePath = fileURLToPath(import.meta.url);

if (process.argv[1] === currentFilePath) {
  startServer(PORT);
}

export default app;
