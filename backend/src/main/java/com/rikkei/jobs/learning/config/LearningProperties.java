package com.rikkei.jobs.learning.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/** Configuration properties for the daily LMS enrollment progress refresh job (DT-02). */
@Component
@ConfigurationProperties(prefix = "app.learning")
public class LearningProperties {

    private String refreshCron = "0 30 1 * * *";
    private String refreshZone = "Asia/Ho_Chi_Minh";
    private int refreshPageSize = 50;

    public String getRefreshCron() {
        return refreshCron;
    }

    public void setRefreshCron(String refreshCron) {
        this.refreshCron = refreshCron;
    }

    public String getRefreshZone() {
        return refreshZone;
    }

    public void setRefreshZone(String refreshZone) {
        this.refreshZone = refreshZone;
    }

    public int getRefreshPageSize() {
        return refreshPageSize;
    }

    public void setRefreshPageSize(int refreshPageSize) {
        this.refreshPageSize = refreshPageSize;
    }
}
