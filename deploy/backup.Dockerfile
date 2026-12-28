# Nightly backup (production spec §5): pg_dump, tar, age, rclone, msmtp.
FROM postgres:17.12-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325
RUN apk add --no-cache age rclone msmtp tzdata coreutils jq
COPY scripts/backup/ /opt/backup/
RUN chmod +x /opt/backup/*.sh
ENTRYPOINT ["/opt/backup/run.sh"]
CMD ["loop"]
