package tr.dersprogrami.widget;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** The hourly job: puts the day's picture on the widget and brings the kept pictures up to date. */
public class Yenileyici extends JobService {
    static final int IS = 42;

    @Override
    public boolean onStartJob(JobParameters p) {
        ProgramWidget.goster(getApplicationContext(), null);
        ProgramWidget.geceYarisiKur(getApplicationContext());
        new Thread(() -> {
            try { ProgramWidget.indir(getApplicationContext()); } catch (Exception ignored) { }
            ProgramWidget.goster(getApplicationContext(), null);
            jobFinished(p, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters p) { return false; }
}
