CREATE INDEX tickets_posted ON tickets(tenant,at);
CREATE INDEX audit_posted ON audit(tenant,json_extract(event,'$.at'));
CREATE UNIQUE INDEX cash_check_id ON changes(tenant,reference) WHERE kind='cashCheck';
CREATE INDEX cash_check_day ON changes(tenant,json_extract(details,'$.date'),seq) WHERE kind='cashCheck';
