export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message
      }));
      return res.status(400).json({
        message: issues[0]?.message || 'Validation failed',
        details: issues
      });
    }
    req.validatedBody = result.data;
    next();
  };
}
