CREATE INDEX masternodes_owner_address_gin
    ON masternodes
    USING gin ((string_to_array(REPLACE(owner_address, ' ', ''), ',')));
