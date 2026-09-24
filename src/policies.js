const POLICY_CATALOG = [
  {
    id: 'POL-001',
    name: 'Payment containment',
    description: 'A payment action may be recommended by the agent but only executes after the required fraud operator approval.',
    appliesTo: ['block_card', 'freeze_account', 'refund_customer'],
    approvalRoutes: ['Fraud Ops Lead', 'Payments Risk Lead'],
    sla: '15 minutes',
  },
  {
    id: 'POL-002',
    name: 'Controlled evidence collection',
    description: 'The agent can request approved verification steps that do not expose sensitive data or make irreversible decisions.',
    appliesTo: ['request_device_verification', 'request_identity_review', 'step_up_auth', 'request_customer_confirmation'],
    approvalRoutes: ['Automated policy control'],
    sla: 'Immediate',
  },
  {
    id: 'POL-003',
    name: 'Customer communication',
    description: 'Customer-facing warnings require an approved template and an authenticated customer channel.',
    appliesTo: ['warn_customer', 'file_sar'],
    approvalRoutes: ['Fraud Ops Lead', 'Compliance Reviewer'],
    sla: '30 minutes',
  },
  {
    id: 'POL-004',
    name: 'Low-risk disposition',
    description: 'A high-confidence, low-risk case may be allowed with monitoring after automated policy evaluation.',
    appliesTo: ['allow_transaction', 'monitor_account'],
    approvalRoutes: ['Automated policy control'],
    sla: 'Immediate',
  },
];

const ACTION_CATALOG = {
  block_card: {
    label: 'Block card',
    policyId: 'POL-001',
    permission: 'payment.containment',
    requiresApproval: true,
    approvalRoute: 'Fraud Ops Lead',
  },
  freeze_account: {
    label: 'Freeze account',
    policyId: 'POL-001',
    permission: 'payment.containment',
    requiresApproval: true,
    approvalRoute: 'Fraud Ops Lead',
  },
  refund_customer: {
    label: 'Issue provisional refund',
    policyId: 'POL-001',
    permission: 'payment.remediation',
    requiresApproval: true,
    approvalRoute: 'Payments Risk Lead',
  },
  request_device_verification: {
    label: 'Request device verification',
    policyId: 'POL-002',
    permission: 'evidence.device_check',
    requiresApproval: false,
    approvalRoute: 'Automated policy control',
  },
  request_identity_review: {
    label: 'Request identity review',
    policyId: 'POL-002',
    permission: 'evidence.identity_review',
    requiresApproval: false,
    approvalRoute: 'Automated policy control',
  },
  request_velocity_check: {
    label: 'Request issuer velocity check',
    policyId: 'POL-002',
    permission: 'evidence.velocity_check',
    requiresApproval: false,
    approvalRoute: 'Automated policy control',
  },
  step_up_auth: {
    label: 'Request step-up authentication',
    policyId: 'POL-002',
    permission: 'evidence.step_up_auth',
    requiresApproval: false,
    approvalRoute: 'Automated policy control',
  },
  request_customer_confirmation: {
    label: 'Ask customer to confirm activity',
    policyId: 'POL-002',
    permission: 'evidence.customer_confirmation',
    requiresApproval: false,
    approvalRoute: 'Automated policy control',
  },
  warn_customer: {
    label: 'Warn customer',
    policyId: 'POL-003',
    permission: 'customer.communication',
    requiresApproval: true,
    approvalRoute: 'Fraud Ops Lead',
  },
  file_sar: {
    label: 'File suspicious activity report',
    policyId: 'POL-003',
    permission: 'compliance.report',
    requiresApproval: true,
    approvalRoute: 'Compliance Reviewer',
  },
  allow_transaction: {
    label: 'Allow transaction',
    policyId: 'POL-004',
    permission: 'payment.allow',
    requiresApproval: false,
    approvalRoute: 'Automated policy control',
  },
  monitor_account: {
    label: 'Monitor account',
    policyId: 'POL-004',
    permission: 'account.monitor',
    requiresApproval: false,
    approvalRoute: 'Automated policy control',
  },
  escalate_analyst: {
    label: 'Escalate to analyst',
    policyId: 'POL-002',
    permission: 'case.escalation',
    requiresApproval: false,
    approvalRoute: 'Automated policy control',
  },
};

function getPolicy(policyId) {
  return POLICY_CATALOG.find((policy) => policy.id === policyId) || null;
}

function getAction(actionType) {
  return ACTION_CATALOG[actionType] || null;
}

function evaluateAction(actionType, context = {}) {
  const action = getAction(actionType);
  if (!action) {
    return {
      allowed: false,
      requiresApproval: true,
      approvalRoute: 'Fraud Ops Lead',
      reason: 'Unknown action type; defaulting to human review.',
    };
  }

  const approved = Boolean(context.approved);
  const actorRole = context.actorRole || 'agent';
  const canExecute = !action.requiresApproval || (approved && actorRole === action.approvalRoute);

  return {
    allowed: canExecute,
    requiresApproval: action.requiresApproval,
    approvalRoute: action.approvalRoute,
    permission: action.permission,
    policyId: action.policyId,
    reason: canExecute
      ? `Allowed by ${action.policyId} for actor ${actorRole}.`
      : action.requiresApproval
        ? `Recommendation is ready, but ${action.approvalRoute} approval is required.`
        : `Actor ${actorRole} does not have ${action.permission}.`,
  };
}

function getPolicySnapshot() {
  return {
    policies: POLICY_CATALOG,
    actions: Object.entries(ACTION_CATALOG).map(([type, value]) => ({ type, ...value })),
  };
}

module.exports = {
  ACTION_CATALOG,
  POLICY_CATALOG,
  evaluateAction,
  getAction,
  getPolicy,
  getPolicySnapshot,
};
